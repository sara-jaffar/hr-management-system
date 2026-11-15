"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { AuditAction, EmployeeStatus, Role, UserStatus } from "@/generated/prisma/enums";
import { recordDeniedAccess } from "@/lib/access-audit";
import { actionFailure, type ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth-authorization";
import { audit } from "@/lib/audit";
import { canActOnTarget } from "@/lib/org-rules";
import {
  assignUserSchema,
  changeEmployeePositionSchema,
  createPositionSchema,
  employeeRefSchema,
  positionIdSchema,
  updatePositionSchema,
} from "@/lib/department-schemas";
import { prisma } from "@/lib/prisma";

// Business-rule errors that are safe to show to HR as they are.
class AssignmentError extends Error {}

function fail(err: unknown): { ok: false; message: string } {
  if (err instanceof AssignmentError) return { ok: false, message: err.message };
  return actionFailure("assignments", err);
}

function firstMessage(error: { issues: readonly { message: string }[] }): string {
  return error.issues[0]?.message ?? "Check the details and try again.";
}

const refresh = () => revalidatePath("/admin", "layout");
const todayIso = () => new Date().toISOString().slice(0, 10);

// Finds a position by title in a department (case-insensitive), reviving it if it was deleted.
async function resolvePosition(departmentId: string, title: string, actorId: string): Promise<string> {
  const existing = await prisma.position.findFirst({
    where: { departmentId, title: { equals: title, mode: "insensitive" } },
    select: { id: true, deletedAt: true },
  });
  if (existing) {
    if (existing.deletedAt) await prisma.position.update({ where: { id: existing.id }, data: { deletedAt: null } });
    return existing.id;
  }
  const created = await prisma.position.create({
    data: { departmentId, title, createdById: actorId },
    select: { id: true },
  });
  return created.id;
}

// Turns a user with no employee record into an employee of one department.
export async function assignUserToDepartment(input: unknown): Promise<ActionResult<{ employeeId: string }>> {
  try {
    const actor = await requirePermission("employee:update");
    const parsed = assignUserSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstMessage(parsed.error) };
    const data = parsed.data;

    const [user, department] = await Promise.all([
      prisma.user.findUnique({
        where: { id: data.userId },
        select: {
          id: true,
          role: true,
          status: true,
          profile: { select: { phone: true } },
          employeeProfile: { select: { id: true, deletedAt: true, status: true } },
        },
      }),
      prisma.department.findFirst({
        where: { id: data.departmentId, deletedAt: null },
        select: { id: true, managerId: true },
      }),
    ]);

    if (!user || user.status !== UserStatus.ACTIVE || (user.role !== Role.EMPLOYEE && user.role !== Role.MANAGER && user.role !== Role.HR_ADMIN)) {
      throw new AssignmentError("Only active employees, managers, and HR administrators can be placed in a department.");
    }
    if (!department) throw new AssignmentError("Department was not found.");

    const existing = user.employeeProfile;
    if (existing && !existing.deletedAt && existing.status !== EmployeeStatus.UNASSIGNED) {
      throw new AssignmentError("This person is already in a department. Move them from the department page.");
    }
    if (existing?.status === EmployeeStatus.TERMINATED) {
      throw new AssignmentError("This employee was terminated and cannot be placed again.");
    }
    if (data.makeManager && (user.role !== Role.MANAGER || department.managerId)) {
      throw new AssignmentError("Only a manager can lead a department that has no manager yet.");
    }

    let positionId: string;
    if (data.positionId) {
      const position = await prisma.position.findFirst({
        where: { id: data.positionId, departmentId: department.id, deletedAt: null },
        select: { id: true },
      });
      if (!position) throw new AssignmentError("Select a position that belongs to this department.");
      positionId = position.id;
    } else {
      positionId = await resolvePosition(department.id, data.newPositionTitle ?? "", actor.user.id);
    }

    const values = {
      departmentId: department.id,
      positionId,
      managerId: data.makeManager ? null : department.managerId,
      status: EmployeeStatus.ACTIVE,
      startDate: new Date(`${data.startDate ?? todayIso()}T00:00:00.000Z`),
      phone: user.profile?.phone ?? null,
      deletedAt: null,
    };

    const employee = await prisma.$transaction(async (transaction) => {
      // A person removed earlier keeps their row (history), so it is revived instead of duplicated.
      const saved = existing
        ? await transaction.employee.update({ where: { id: existing.id }, data: values, select: { id: true } })
        : await transaction.employee.create({ data: { userId: user.id, ...values }, select: { id: true } });

      if (data.makeManager) {
        await transaction.department.update({ where: { id: department.id }, data: { managerId: saved.id } });
        await transaction.employee.updateMany({
          where: { departmentId: department.id, deletedAt: null, id: { not: saved.id } },
          data: { managerId: saved.id },
        });
      }

      await audit({
        action: AuditAction.EMPLOYEE_UPDATED,
        actorId: actor.user.id,
        subjectId: user.id,
        entityType: "Employee",
        entityId: saved.id,
        before: existing ? { status: EmployeeStatus.UNASSIGNED } : {},
        after: { departmentId: department.id, positionId, status: EmployeeStatus.ACTIVE },
      }, transaction);
      return saved;
    });

    refresh();
    return { ok: true, data: { employeeId: employee.id } };
  } catch (err) {
    return fail(err);
  }
}

// Takes someone out of their department. The row is kept for history and the person
// goes back to the "Awaiting assignment" list.
export async function removeEmployeeFromDepartment(input: unknown): Promise<ActionResult<null>> {
  try {
    const actor = await requirePermission("employee:update");
    const parsed = employeeRefSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstMessage(parsed.error) };

    const target = await prisma.employee.findFirst({
      where: { id: parsed.data.employeeId, deletedAt: null },
      select: {
        id: true,
        userId: true,
        departmentId: true,
        user: { select: { role: true } },
        managedDepartment: { select: { id: true } },
      },
    });
    if (!target) throw new AssignmentError("Employee was not found.");

    if (!canActOnTarget(actor.user.role, target.user.role)) {
      await recordDeniedAccess(await headers(), {
        actorId: actor.user.id,
        permission: "employee:update",
        path: `/employees/${target.id}`,
      });
      throw new AssignmentError("You are not authorized to modify this employee.");
    }
    if (target.userId === actor.user.id) throw new AssignmentError("You cannot remove yourself from your department.");
    if (target.managedDepartment) {
      throw new AssignmentError("This person manages the department. Assign a different manager first.");
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: target.id },
        data: { status: EmployeeStatus.UNASSIGNED, managerId: null },
      });
      await tx.employee.updateMany({ where: { managerId: target.id }, data: { managerId: null } });
      await tx.leaveRequest.updateMany({
        where: { employeeId: target.id, status: "PENDING" },
        data: { status: "CANCELLED", cancelledAt: now },
      });
      await audit({
          action: AuditAction.EMPLOYEE_UPDATED,
          actorId: actor.user.id,
          subjectId: target.userId,
          entityType: "Employee",
          entityId: target.id,
          before: { status: "ACTIVE", departmentId: target.departmentId },
          after: { status: "UNASSIGNED", departmentId: target.departmentId },
          metadata: { removedFromDepartment: true },
        }, tx);
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return fail(err);
  }
}

export async function changeEmployeePosition(input: unknown): Promise<ActionResult<null>> {
  try {
    const actor = await requirePermission("employee:update");
    const parsed = changeEmployeePositionSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstMessage(parsed.error) };

    const employee = await prisma.employee.findFirst({
      where: { id: parsed.data.employeeId, deletedAt: null },
      select: { id: true, userId: true, departmentId: true },
    });
    if (!employee) throw new AssignmentError("Employee was not found.");

    const position = await prisma.position.findFirst({
      where: { id: parsed.data.positionId, departmentId: employee.departmentId, deletedAt: null },
      select: { id: true },
    });
    if (!position) throw new AssignmentError("Select a position that belongs to this department.");

    await prisma.$transaction(async (tx) => {
      await tx.employee.update({ where: { id: employee.id }, data: { positionId: position.id } });
      await audit({
          action: AuditAction.EMPLOYEE_UPDATED,
          actorId: actor.user.id,
          subjectId: employee.userId,
          entityType: "Employee",
          entityId: employee.id,
          after: { positionId: position.id },
        }, tx);
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return fail(err);
  }
}

export async function createPosition(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requirePermission("employee:update");
    const parsed = createPositionSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstMessage(parsed.error) };

    const department = await prisma.department.findFirst({
      where: { id: parsed.data.departmentId, deletedAt: null },
      select: { id: true },
    });
    if (!department) throw new AssignmentError("Department was not found.");

    const existing = await prisma.position.findFirst({
      where: { departmentId: department.id, title: { equals: parsed.data.title, mode: "insensitive" } },
      select: { id: true, deletedAt: true },
    });
    if (existing && !existing.deletedAt) throw new AssignmentError("This position already exists in the department.");

    const id = existing
      ? (await prisma.position.update({ where: { id: existing.id }, data: { deletedAt: null, title: parsed.data.title }, select: { id: true } })).id
      : (await prisma.position.create({
          data: { departmentId: department.id, title: parsed.data.title, createdById: actor.user.id },
          select: { id: true },
        })).id;

    await audit({
      action: AuditAction.DEPARTMENT_UPDATED,
      actorId: actor.user.id,
      entityType: "Position",
      entityId: id,
      before: existing ? { deletedAt: existing.deletedAt } : {},
      after: { departmentId: department.id, positionId: id, title: parsed.data.title, deletedAt: null },
    });
    refresh();
    return { ok: true, data: { id } };
  } catch (err) {
    return fail(err);
  }
}

export async function updatePosition(input: unknown): Promise<ActionResult<null>> {
  try {
    const actor = await requirePermission("employee:update");
    const parsed = updatePositionSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstMessage(parsed.error) };

    const position = await prisma.position.findFirst({
      where: { id: parsed.data.id, deletedAt: null },
      select: { id: true, departmentId: true },
    });
    if (!position) throw new AssignmentError("Position was not found.");

    const duplicate = await prisma.position.findFirst({
      where: {
        departmentId: position.departmentId,
        id: { not: position.id },
        title: { equals: parsed.data.title, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate) throw new AssignmentError("That title is already used in this department.");

    await prisma.$transaction(async (tx) => {
      const current = await tx.position.findUnique({ where: { id: position.id }, select: { title: true } });
      await tx.position.update({ where: { id: position.id }, data: { title: parsed.data.title } });
      await audit({
        action: AuditAction.DEPARTMENT_UPDATED,
        actorId: actor.user.id,
        entityType: "Position",
        entityId: position.id,
        before: { title: current?.title },
        after: { title: parsed.data.title },
      }, tx);
    });
    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return fail(err);
  }
}

export async function deletePosition(input: unknown): Promise<ActionResult<null>> {
  try {
    const actor = await requirePermission("employee:update");
    const parsed = positionIdSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: firstMessage(parsed.error) };

    const position = await prisma.position.findFirst({
      where: { id: parsed.data.id, deletedAt: null },
      select: {
        id: true,
        departmentId: true,
        _count: { select: { employees: { where: { deletedAt: null } } } },
      },
    });
    if (!position) throw new AssignmentError("Position was not found.");
    if (position._count.employees > 0) {
      throw new AssignmentError("Move the people in this position to another position first.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.position.update({ where: { id: position.id }, data: { deletedAt: new Date() } });
      await audit({
        action: AuditAction.DEPARTMENT_UPDATED,
        actorId: actor.user.id,
        entityType: "Position",
        entityId: position.id,
        before: { deletedAt: null },
        after: { deleted: true },
      }, tx);
    });
    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return fail(err);
  }
}
"use server";

import { AuditAction, Role } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import {
  addEmployeeToDepartmentSchema,
  departmentIdSchema,
  departmentSchema,
  updateDepartmentSchema,
} from "@/lib/department-schemas";

const departmentSelect = {
  id: true,
  name: true,
  description: true,
  managerId: true,
  employees: {
    where: { deletedAt: null },
    select: { id: true },
  },
  manager: { select: { id: true, user: { select: { name: true, status: true } } } },
} as const;

async function validateManager(managerId: string | null | undefined) {
  if (!managerId) return null;
  return prisma.employee.findFirst({
    where: {
      id: managerId,
      deletedAt: null,
      status: "ACTIVE",
      user: { role: Role.MANAGER, status: "ACTIVE" },
    },
    select: { id: true, departmentId: true, managedDepartment: { select: { id: true } } },
  });
}

export async function listDepartments() {
  await requirePermission("employee:view-all");
  const departments = await prisma.department.findMany({
    where: { deletedAt: null },
    select: departmentSelect,
    orderBy: { name: "asc" },
  });
  return departments.map(({ employees, ...department }) => ({
    ...department,
    employeeCount: employees.length,
  }));
}

export async function createDepartment(input: unknown) {
  const actor = await requirePermission("employee:update");
  const parsed = departmentSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid department details.");
  const manager = await validateManager(parsed.data.managerId);
  if (parsed.data.managerId && !manager) throw new Error("Select an active manager.");
  if (manager?.managedDepartment) throw new Error("This manager is already assigned to another department.");

  const department = await prisma.$transaction(async (transaction) => {
    const created = await transaction.department.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        managerId: manager?.id ?? null,
        createdById: actor.user.id,
      },
      select: departmentSelect,
    });
    await audit({
      action: AuditAction.DEPARTMENT_CREATED,
      actorId: actor.user.id,
      entityType: "Department",
      entityId: created.id,
      before: {},
      after: { name: created.name, managerId: created.managerId },
    }, transaction);
    return created;
  });
  const { employees, ...result } = department;
  return { ...result, employeeCount: employees.length };
}

export async function updateDepartment(input: unknown) {
  const actor = await requirePermission("employee:update");
  const parsed = updateDepartmentSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid department details.");
  const existing = await prisma.department.findFirst({
    where: { id: parsed.data.id, deletedAt: null },
    select: { id: true, name: true, description: true, managerId: true },
  });
  if (!existing) throw new Error("Department was not found.");
  const manager = await validateManager(parsed.data.managerId);
  if (parsed.data.managerId && !manager) throw new Error("Select an active manager.");
  if (manager?.managedDepartment && manager.managedDepartment.id !== existing.id) {
    throw new Error("This manager is already assigned to another department.");
  }

  const department = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.department.update({
      where: { id: existing.id },
      data: { name: parsed.data.name, description: parsed.data.description || null, managerId: manager?.id ?? null },
      select: departmentSelect,
    });
    await transaction.employee.updateMany({
      where: {
        departmentId: updated.id,
        deletedAt: null,
        ...(manager ? { id: { not: manager.id } } : {}),
      },
      data: { managerId: manager?.id ?? null },
    });
    await audit({
      action: AuditAction.DEPARTMENT_UPDATED,
      actorId: actor.user.id,
      entityType: "Department",
      entityId: updated.id,
      before: { name: existing.name, description: existing.description, managerId: existing.managerId },
      after: { name: updated.name, description: updated.description, managerId: updated.managerId },
    }, transaction);
    return updated;
  });
  const { employees, ...result } = department;
  return { ...result, employeeCount: employees.length };
}

export async function deleteDepartment(input: unknown) {
  const actor = await requirePermission("employee:update");
  const parsed = departmentIdSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid department identifier.");
  const department = await prisma.department.findFirst({
    where: { id: parsed.data.id, deletedAt: null },
    select: { id: true, _count: { select: { employees: { where: { deletedAt: null } }, positions: { where: { deletedAt: null } } } } },
  });
  if (!department) throw new Error("Department was not found.");
  if (department._count.employees > 0 || department._count.positions > 0) {
    throw new Error("Move employees and positions before deleting this department.");
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.department.update({ where: { id: department.id }, data: { deletedAt: new Date() } });
    await audit({
      action: AuditAction.DEPARTMENT_UPDATED,
      actorId: actor.user.id,
      entityType: "Department",
      entityId: department.id,
      before: { deletedAt: null },
      after: { deleted: true },
    }, transaction);
  });
  return { success: true as const };
}

export async function addEmployeeToDepartment(input: unknown) {
  const actor = await requirePermission("employee:update");
  const parsed = addEmployeeToDepartmentSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee assignment.");

  const [department, employee, position] = await Promise.all([
    prisma.department.findFirst({
      where: { id: parsed.data.departmentId, deletedAt: null },
      select: { id: true, managerId: true },
    }),
    prisma.employee.findFirst({
      where: { id: parsed.data.employeeId, deletedAt: null },
      select: { id: true, userId: true, departmentId: true, positionId: true, status: true, managedDepartment: { select: { id: true } } },
    }),
    prisma.position.findFirst({
      where: { id: parsed.data.positionId, departmentId: parsed.data.departmentId, deletedAt: null },
      select: { id: true },
    }),
  ]);
  if (!department || !employee || !position) throw new Error("Select an existing employee and a valid department position.");
  if (employee.departmentId === department.id) throw new Error("This employee is already in the department.");
  if (employee.managedDepartment) throw new Error("Move this department manager only after assigning a different manager.");

  await prisma.$transaction(async (transaction) => {
    await transaction.employee.update({
      where: { id: employee.id },
      data: {
        departmentId: department.id,
        positionId: position.id,
        managerId: department.managerId === employee.id ? null : department.managerId,
      },
    });
    await audit({
      action: AuditAction.EMPLOYEE_UPDATED,
      actorId: actor.user.id,
      subjectId: employee.userId,
      entityType: "Employee",
      entityId: employee.id,
      before: { departmentId: employee.departmentId, positionId: employee.positionId, status: employee.status },
      after: { departmentId: department.id, positionId: position.id, status: "ACTIVE" },
    }, transaction);
  });

  return { success: true as const };
}

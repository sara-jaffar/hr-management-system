"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { AuditAction, EmployeeStatus, Role } from "@/generated/prisma/enums";
import { recordDeniedAccess } from "@/lib/access-audit";
import { requirePermission, requireSession, type UserRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { createEmployeeSchema, employeeIdSchema, updateEmployeeSchema } from "@/lib/employee-schemas";

const listEmployeesSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["CURRENT", "ALL", "ACTIVE", "ON_LEAVE", "TERMINATED"]).default("CURRENT"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const employeeSelect = {
  id: true,
  userId: true,
  status: true,
  startDate: true,
  phone: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { name: true, email: true, role: true, status: true } },
  department: { select: { id: true, name: true } },
  position: { select: { id: true, title: true } },
  manager: { select: { id: true, user: { select: { name: true } } } },
} as const;

type EmployeeRecord = Awaited<
  ReturnType<typeof prisma.employee.findFirst<{ select: typeof employeeSelect }>>
>;

function serializeEmployee(employee: NonNullable<EmployeeRecord>) {
  return {
    ...employee,
    startDate: employee.startDate.toISOString().slice(0, 10),
    createdAt: employee.createdAt.toISOString(),
    updatedAt: employee.updatedAt.toISOString(),
  };
}

async function employeeScope(role: UserRole, userId: string) {
  if (role === "SUPER_ADMIN" || role === "HR_ADMIN") return {};
  if (role === "EMPLOYEE") return { userId };

  const manager = await prisma.employee.findUnique({
    where: { userId },
    select: { id: true },
  });
  return manager ? { managerId: manager.id } : { id: "__no_employee_scope__" };
}

async function requireEmployeeTarget(
  id: string,
  actor: Awaited<ReturnType<typeof requireSession>>,
  permission: "employee:update" | "employee:deactivate",
) {
  const target = await prisma.employee.findUnique({
    where: { id },
    select: { id: true, userId: true, departmentId: true, deletedAt: true, managedDepartment: { select: { id: true } }, user: { select: { role: true } } },
  });

  if (!target || target.deletedAt) throw new Error("Employee was not found.");

  if (actor.user.role === "HR_ADMIN" && target.user.role === Role.SUPER_ADMIN) {
    await recordDeniedAccess(await headers(), {
      actorId: actor.user.id,
      permission,
      path: `/employees/${id}`,
    });
    throw new Error("You are not authorized to modify this employee.");
  }

  return target;
}

async function requireListPermission(role: UserRole) {
  const permission =
    role === "EMPLOYEE"
      ? "employee:view-own"
      : role === "MANAGER"
        ? "employee:view-direct-reports"
        : "employee:view-all";
  return requirePermission(permission);
}

export async function listEmployees(input: unknown) {
  const parsed = listEmployeesSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee list filters.");

  const session = await requireSession();
  await requireListPermission(session.user.role);
  const { search, status, page, pageSize } = parsed.data;
  const scope = await employeeScope(session.user.role, session.user.id);
  const where = {
    ...scope,
    deletedAt: null,
    ...(status === "CURRENT"
      ? { status: { in: [EmployeeStatus.ACTIVE, EmployeeStatus.ON_LEAVE] } }
      : status === "ALL"
        ? {}
        : { status: status as EmployeeStatus }),
    ...(search
      ? {
          OR: [
            { user: { name: { contains: search, mode: "insensitive" as const } } },
            { user: { email: { contains: search, mode: "insensitive" as const } } },
            { department: { name: { contains: search, mode: "insensitive" as const } } },
            { position: { title: { contains: search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [total, employees] = await prisma.$transaction([
    prisma.employee.count({ where }),
    prisma.employee.findMany({
      where,
      select: employeeSelect,
      orderBy: { user: { name: "asc" } },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const today = new Date();
  const onLeave = new Set(
    (
      await prisma.leaveRequest.findMany({
        where: {
          status: "APPROVED",
          startDate: { lte: today },
          endDate: { gte: today },
          employeeId: { in: employees.map((employee) => employee.id) },
        },
        select: { employeeId: true },
      })
    ).map((request) => request.employeeId),
  );

  return {
    employees: employees.map((employee) => ({
      ...serializeEmployee(employee),
      status: onLeave.has(employee.id) ? EmployeeStatus.ON_LEAVE : employee.status === EmployeeStatus.ON_LEAVE ? EmployeeStatus.ACTIVE : employee.status,
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getEmployee(input: unknown) {
  const parsed = employeeIdSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee identifier.");
  const session = await requireSession();
  await requireListPermission(session.user.role);

  const employee = await prisma.employee.findFirst({
    where: { id: parsed.data.id, ...await employeeScope(session.user.role, session.user.id), deletedAt: null },
    select: employeeSelect,
  });
  if (!employee) throw new Error("Employee was not found.");
  return serializeEmployee(employee);
}

export async function createEmployee(input: unknown) {
  const actor = await requirePermission("employee:create");
  const parsed = createEmployeeSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee details.");

  const [user, department, position] = await Promise.all([
    prisma.user.findUnique({ where: { id: parsed.data.userId }, select: { id: true, role: true } }),
    prisma.department.findFirst({ where: { id: parsed.data.departmentId, deletedAt: null }, select: { id: true, managerId: true } }),
    prisma.position.findFirst({ where: { id: parsed.data.positionId, deletedAt: null } }),
  ]);
  const managerId = parsed.data.managerId ?? department?.managerId ?? null;
  const manager = managerId
    ? await prisma.employee.findFirst({ where: { id: managerId, deletedAt: null, departmentId: parsed.data.departmentId, user: { role: Role.MANAGER, status: "ACTIVE" } }, select: { id: true } })
    : null;

  if (!user || (user.role === Role.SUPER_ADMIN && actor.user.role === "HR_ADMIN")) {
    throw new Error("Unable to create this employee.");
  }
  if (!department || !position || position.departmentId !== department.id || (managerId && !manager)) {
    throw new Error("Unable to create this employee.");
  }

  const employee = await prisma.$transaction(async (transaction) => {
    const created = await transaction.employee.create({
      data: {
        userId: user.id,
        departmentId: department.id,
        positionId: position.id,
        managerId: manager?.id ?? null,
        status: parsed.data.status,
        startDate: new Date(`${parsed.data.startDate}T00:00:00.000Z`),
        phone: parsed.data.phone ?? null,
      },
      select: employeeSelect,
    });
    await transaction.auditLog.create({
      data: { action: AuditAction.EMPLOYEE_CREATED, success: true, actorId: actor.user.id, subjectId: user.id },
    });
    return created;
  });
  return serializeEmployee(employee);
}

export async function updateEmployee(input: unknown) {
  const actor = await requirePermission("employee:update");
  const parsed = updateEmployeeSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee details.");
  const target = await requireEmployeeTarget(parsed.data.id, actor, "employee:update");

  const [department, position] = await Promise.all([
    prisma.department.findFirst({ where: { id: parsed.data.departmentId, deletedAt: null }, select: { id: true, managerId: true } }),
    prisma.position.findFirst({ where: { id: parsed.data.positionId, deletedAt: null } }),
  ]);
  const managerId = parsed.data.managerId ?? department?.managerId ?? null;
  const manager = managerId
    ? await prisma.employee.findFirst({ where: { id: managerId, deletedAt: null, departmentId: parsed.data.departmentId, user: { role: Role.MANAGER, status: "ACTIVE" } }, select: { id: true } })
    : null;
  const effectiveManager = manager?.id === target.id ? null : manager;
  if (!department || !position || position.departmentId !== department.id || (managerId && !manager)) {
    throw new Error("Unable to update this employee.");
  }
  if (target.managedDepartment && target.departmentId !== department.id) {
    throw new Error("Assign a different manager before moving this department manager.");
  }

  const employee = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.employee.update({
      where: { id: target.id },
      data: {
        departmentId: department.id,
        positionId: position.id,
        managerId: effectiveManager?.id ?? null,
        status: parsed.data.status,
        startDate: new Date(`${parsed.data.startDate}T00:00:00.000Z`),
        phone: parsed.data.phone ?? null,
      },
      select: employeeSelect,
    });
    await transaction.auditLog.create({
      data: { action: AuditAction.EMPLOYEE_UPDATED, success: true, actorId: actor.user.id, subjectId: target.userId },
    });
    return updated;
  });
  return serializeEmployee(employee);
}

export async function deactivateEmployee(input: unknown) {
  const actor = await requirePermission("employee:deactivate");
  const parsed = employeeIdSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee identifier.");
  const target = await requireEmployeeTarget(parsed.data.id, actor, "employee:deactivate");
  if (target.userId === actor.user.id) {
    throw new Error("You cannot deactivate your own account.");
  }

  await prisma.$transaction(async (transaction) => {
    await transaction.employee.update({
      where: { id: target.id },
      data: { status: EmployeeStatus.TERMINATED, deletedAt: new Date() },
    });
    await transaction.user.update({
      where: { id: target.userId },
      data: { status: "DISABLED" },
    });
    await transaction.leaveRequest.updateMany({
      where: { employeeId: target.id, status: "PENDING" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    await transaction.auditLog.create({
      data: {
        action: AuditAction.LEAVE_CANCELLED,
        success: true,
        actorId: actor.user.id,
        subjectId: target.userId,
        metadata: { reason: "employee_deactivated" },
      },
    });
    await transaction.auditLog.create({
      data: { action: AuditAction.EMPLOYEE_DEACTIVATED, success: true, actorId: actor.user.id, subjectId: target.userId },
    });
  });
  return { success: true as const };
}

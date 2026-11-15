"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuditAction, EmployeeStatus, Role } from "@/generated/prisma/enums";
import { recordDeniedAccess } from "@/lib/access-audit";
import { audit } from "@/lib/audit";
import { requirePermission, requireSession, type UserRole } from "@/lib/auth-authorization";
import { buildInviteUrl, reissueInvitation, requestContext } from "@/lib/invitations";
import { prisma } from "@/lib/prisma";
import { createEmployeeSchema, employeeIdSchema, updateEmployeeSchema } from "@/lib/employee-schemas";
import { canActOnTarget, canCreateEmployeeForRole, canDeactivate, canReactivate } from "@/lib/org-rules";

const listEmployeesSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["CURRENT", "ALL", "ACTIVE", "ON_LEAVE", "TERMINATED"]).default("CURRENT"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const deactivateSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().min(3, "Enter a reason.").max(500),
});

const reactivateSchema = z.object({
  id: z.string().uuid(),
  departmentId: z.string().uuid(),
  positionId: z.string().uuid(),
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

  if (!canActOnTarget(actor.user.role, target.user.role)) {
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
      ? { status: { in: [EmployeeStatus.ACTIVE, EmployeeStatus.ON_LEAVE, EmployeeStatus.UNASSIGNED] } }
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

  if (!user || !canCreateEmployeeForRole(user.role)) {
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
    await audit(
      {
        action: AuditAction.EMPLOYEE_CREATED,
        actorId: actor.user.id,
        subjectId: user.id,
        entityType: "Employee",
        entityId: created.id,
      },
      transaction,
    );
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
    await audit(
      {
        action: AuditAction.EMPLOYEE_UPDATED,
        actorId: actor.user.id,
        subjectId: target.userId,
        entityType: "Employee",
        entityId: target.id,
        before: { departmentId: target.departmentId },
        after: { departmentId: department.id, positionId: position.id, status: parsed.data.status },
      },
      transaction,
    );
    return updated;
  });
  return serializeEmployee(employee);
}

export async function deactivateEmployee(input: unknown) {
  const actor = await requirePermission("employee:deactivate");
  const parsed = deactivateSchema.safeParse(input);
  if (!parsed.success) throw new Error("Enter a reason of at least 3 characters.");

  const employeeTarget = await prisma.employee.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, userId: true, departmentId: true, deletedAt: true, managedDepartment: { select: { id: true } }, user: { select: { role: true, status: true } } },
  });
  const userTarget = employeeTarget
    ? null
    : await prisma.user.findUnique({ where: { id: parsed.data.id }, select: { id: true, role: true, status: true } });
  const target = employeeTarget
    ? { ...employeeTarget, userId: employeeTarget.userId, role: employeeTarget.user.role, userStatus: employeeTarget.user.status }
    : userTarget
      ? { id: null, userId: userTarget.id, departmentId: null, deletedAt: null, managedDepartment: null, role: userTarget.role, userStatus: userTarget.status }
      : null;
  if (!target || target.deletedAt) throw new Error("Employee was not found.");
  if (!canActOnTarget(actor.user.role, target.role)) {
    throw new Error("You are not authorized to modify this employee.");
  }
  const roleResult = canDeactivate({
    actorId: actor.user.id,
    userId: target.userId,
    role: target.role,
  }, {
    hrAdmins: await prisma.user.count({ where: { role: Role.HR_ADMIN, status: "ACTIVE" } }),
    superAdmins: await prisma.user.count({ where: { role: Role.SUPER_ADMIN, status: "ACTIVE" } }),
  });
  if (!roleResult.allowed) throw new Error(roleResult.reason);
  if (target.managedDepartment) {
    throw new Error("Assign a different manager to this department before deactivating this person.");
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    if (target.id) {
      await tx.employee.update({
        where: { id: target.id },
        data: { status: EmployeeStatus.TERMINATED, deletedAt: now },
      });
    }
    // Anyone who reported to this person is left without a manager instead of pointing at a ghost.
    if (target.id) {
      await tx.employee.updateMany({ where: { managerId: target.id }, data: { managerId: null } });
    }

    await tx.user.update({
      where: { id: target.userId },
      data: {
        status: "DISABLED",
        deactivatedAt: now,
        deactivatedById: actor.user.id,
        deactivationReason: parsed.data.reason,
      },
    });
    // Kill every session and any unused invite or reset link right away.
    await tx.session.deleteMany({ where: { userId: target.userId } });
    await tx.authToken.updateMany({ where: { userId: target.userId, usedAt: null }, data: { usedAt: now } });

    const cancelled = target.id
      ? await tx.leaveRequest.updateMany({
          where: { employeeId: target.id, status: "PENDING" },
          data: { status: "CANCELLED", cancelledAt: now },
        })
      : { count: 0 };
    if (cancelled.count > 0) {
      await audit(
        {
          action: AuditAction.LEAVE_CANCELLED,
          actorId: actor.user.id,
          subjectId: target.userId,
          metadata: { reason: "employee_deactivated", count: cancelled.count },
        },
        tx,
      );
    }

    await audit(
      {
        action: AuditAction.EMPLOYEE_DEACTIVATED,
        actorId: actor.user.id,
        subjectId: target.userId,
        entityType: target.id ? "Employee" : "User",
        entityId: target.id ?? target.userId,
        before: { userStatus: target.userStatus, employeeStatus: employeeTarget?.user.status ?? null },
        after: { userStatus: "DISABLED", employeeStatus: target.id ? "TERMINATED" : null },
        metadata: { reason: parsed.data.reason },
      },
      tx,
    );
  });
  return { success: true as const };
}

// Reactivation re-validates the department and position, then sends the person back through
// the invitation flow so they choose a fresh password. The link is shown to the admin once.
export async function reactivateEmployee(input: unknown) {
  const actor = await requirePermission("employee:deactivate");
  const parsed = reactivateSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid reactivation details.");

  const target = await prisma.employee.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, userId: true, deletedAt: true, status: true, user: { select: { role: true } } },
  });
  if (!target || !canReactivate({ deletedAt: target.deletedAt, status: target.status })) throw new Error("Only deactivated employees can be reactivated.");
  if (!canActOnTarget(actor.user.role, target.user.role)) {
    throw new Error("You are not authorized to modify this employee.");
  }

  const [department, position] = await Promise.all([
    prisma.department.findFirst({
      where: { id: parsed.data.departmentId, deletedAt: null },
      select: { id: true, managerId: true },
    }),
    prisma.position.findFirst({ where: { id: parsed.data.positionId, deletedAt: null } }),
  ]);
  if (!department || !position || position.departmentId !== department.id) {
    throw new Error("Choose a valid department and position.");
  }

  const context = await requestContext();
  const issued = await prisma.$transaction(async (tx) => {
    await tx.employee.update({
      where: { id: target.id },
      data: {
        deletedAt: null,
        status: EmployeeStatus.ACTIVE,
        departmentId: department.id,
        positionId: position.id,
        managerId: department.managerId && department.managerId !== target.id ? department.managerId : null,
      },
    });
    await tx.user.update({
      where: { id: target.userId },
      data: {
        status: "INVITED", // must set a new password before signing in
        deactivatedAt: null,
        deactivatedById: null,
        deactivationReason: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    const link = await reissueInvitation(tx, { userId: target.userId, actorId: actor.user.id, ...context });
    await audit(
      {
        action: AuditAction.EMPLOYEE_REACTIVATED,
        actorId: actor.user.id,
        subjectId: target.userId,
        entityType: "Employee",
        entityId: target.id,
        before: { status: "TERMINATED" },
        after: { status: "ACTIVE", departmentId: department.id, positionId: position.id },
      },
      tx,
    );
    return link;
  });

  return { success: true as const, inviteUrl: buildInviteUrl(issued.rawToken), expiresAt: issued.expiresAt };
}

export async function reissueEmployeeInvite(input: unknown) {
  const actor = await requirePermission("admin:invite");
  const parsed = employeeIdSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid employee identifier.");

  const target = await prisma.employee.findFirst({
    where: { id: parsed.data.id, deletedAt: null },
    select: { id: true, userId: true, user: { select: { role: true, status: true } } },
  });
  if (!target || target.user.status !== "INVITED") {
    throw new Error("This person does not have an active invitation.");
  }
  if (actor.user.role === "HR_ADMIN" && target.user.role === Role.SUPER_ADMIN) {
    throw new Error("You are not authorized to modify this employee.");
  }

  const context = await requestContext();
  const issued = await prisma.$transaction((tx) =>
    reissueInvitation(tx, { userId: target.userId, actorId: actor.user.id, ...context }),
  );
  revalidatePath("/admin/people");
  return { success: true as const, inviteUrl: buildInviteUrl(issued.rawToken), expiresAt: issued.expiresAt };
}
"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  AuditAction,
  EmployeeStatus,
  LeaveApprovalStage,
  LeaveApprovalStatus,
  LeaveRequestStatus,
  LeaveType,
  Role,
  UserStatus,
} from "@/generated/prisma/enums";
import { requireSession, type UserRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { workingDaysBetween } from "@/lib/leave-calendar";

const createSchema = z.object({
  type: z.enum(["ANNUAL", "SICK", "PERSONAL", "UNPAID"]),
  startDate: z.string().date(),
  endDate: z.string().date(),
  reason: z.string().trim().min(3, "Reason must be at least 3 characters.").max(500),
  employeeId: z.string().uuid().optional(),
});
const decisionSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  comment: z.string().trim().max(500).optional(),
});
const idSchema = z.object({ id: z.string().uuid() });
const filterSchema = z.object({
  view: z.enum(["own", "team", "all"]).default("own"),
  status: z.enum(["ALL", "PENDING", "APPROVED", "REJECTED", "CANCELLED"]).default("ALL"),
  departmentId: z.string().uuid().optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});

export type LeaveResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

type Actor = { id: string; role: UserRole; status: UserStatus };

function ok<T>(data: T): LeaveResult<T> {
  return { ok: true, data };
}

function fail(code: string, message: string): LeaveResult<never> {
  return { ok: false, code, message };
}

async function activeActor(): Promise<LeaveResult<Actor>> {
  const session = await requireSession();
  const actor = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, role: true, status: true } });
  if (!actor || actor.status !== UserStatus.ACTIVE) return fail("ACCOUNT_INACTIVE", "Your account is not active.");
  return ok(actor);
}

async function ownEmployee(actorId: string) {
  return prisma.employee.findFirst({
    where: { userId: actorId, deletedAt: null, user: { status: UserStatus.ACTIVE } },
    select: { id: true, managerId: true, status: true, departmentId: true },
  });
}

function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function stageRows(role: Role, managerId: string | null): LeaveApprovalStage[] {
  if (role === Role.EMPLOYEE && managerId) return [LeaveApprovalStage.MANAGER, LeaveApprovalStage.HR];
  return [LeaveApprovalStage.HR];
}

function currentYearRange() {
  const year = new Date().getUTCFullYear();
  return { start: new Date(`${year}-01-01T00:00:00.000Z`), end: new Date(`${year + 1}-01-01T00:00:00.000Z`) };
}

async function annualBalance(employeeId: string) {
  const { start, end } = currentYearRange();
  const requests = await prisma.leaveRequest.findMany({
    where: { employeeId, type: LeaveType.ANNUAL, startDate: { gte: start, lt: end }, status: { in: [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED] } },
    select: { days: true, status: true },
  });
  const used = requests.filter((request) => request.status === LeaveRequestStatus.APPROVED).reduce((sum, request) => sum + request.days, 0);
  const pending = requests.filter((request) => request.status === LeaveRequestStatus.PENDING).reduce((sum, request) => sum + request.days, 0);
  return { entitlement: 30, used, pending, remaining: Math.max(0, 30 - used - pending) };
}

function canSeeReason(actor: Actor, request: { employee: { userId: string }; approvals: { approverId: string | null }[] }) {
  return actor.role === Role.HR_ADMIN || actor.role === Role.SUPER_ADMIN || actor.role === Role.MANAGER || request.employee.userId === actor.id || request.approvals.some((approval) => approval.approverId === actor.id);
}

function approvalLabel(approval: { stage: LeaveApprovalStage; status: LeaveApprovalStatus; approver: { name: string } | null; decidedAt: Date | null }) {
  const stage = approval.stage === LeaveApprovalStage.MANAGER ? "Manager" : "HR";
  const label = approval.status === LeaveApprovalStatus.PENDING ? "Waiting" : approval.status === LeaveApprovalStatus.APPROVED ? "Approved" : "Rejected";
  return { stage, status: approval.status, label, approverName: approval.approver?.name ?? "Assigned approver", decidedAt: approval.decidedAt?.toISOString() ?? null };
}

export async function createLeaveRequest(input: unknown): Promise<LeaveResult<{ id: string }>> {
  try {
    const actorResult = await activeActor();
    if (!actorResult.ok) return actorResult;
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the leave form.");
    let employee: Awaited<ReturnType<typeof ownEmployee>>;
    let targetUserId = actorResult.data.id;
    let targetRole = actorResult.data.role;
    if (parsed.data.employeeId) {
      if (actorResult.data.role !== Role.HR_ADMIN && actorResult.data.role !== Role.SUPER_ADMIN) {
        return fail("FORBIDDEN", "Only HR administrators can create a leave request for another employee.");
      }
      const selectedEmployee = await prisma.employee.findFirst({
        where: { id: parsed.data.employeeId, deletedAt: null, user: { status: UserStatus.ACTIVE } },
        select: { id: true, managerId: true, status: true, departmentId: true, user: { select: { id: true, role: true } } },
      });
      if (!selectedEmployee) return fail("ACCOUNT_INACTIVE", "The selected employee is not active.");
      if (selectedEmployee.user.id === actorResult.data.id) return fail("VALIDATION", "Use the standard request form for your own leave.");
      employee = {
        id: selectedEmployee.id,
        managerId: selectedEmployee.managerId,
        status: selectedEmployee.status,
        departmentId: selectedEmployee.departmentId,
      };
      targetUserId = selectedEmployee.user.id;
      targetRole = selectedEmployee.user.role;
    } else {
      employee = await ownEmployee(actorResult.data.id);
    }
    if (!employee || employee.status === EmployeeStatus.TERMINATED) return fail("ACCOUNT_INACTIVE", "Terminated users cannot request leave.");
    const start = dateOnly(parsed.data.startDate);
    const end = dateOnly(parsed.data.endDate);
    if (start < dateOnly(new Date().toISOString().slice(0, 10))) return fail("PAST_DATE", "Leave cannot start in the past.");
    if (end < start) return fail("DATE_RANGE", "End date must be on or after start date.");
    const days = workingDaysBetween(start, end);
    if (days < 1) return fail("WEEKEND_ONLY", "Choose at least one working day. Bahrain weekends are Friday and Saturday.");
    if (parsed.data.type !== LeaveType.SICK) {
      const balance = await annualBalance(employee.id);
      if (days > balance.remaining) return fail("INSUFFICIENT_BALANCE", `Only ${balance.remaining} days of annual leave remaining.`);
    }
    const overlap = await prisma.leaveRequest.findFirst({
      where: { employeeId: employee.id, status: { in: [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED] }, startDate: { lte: end }, endDate: { gte: start } },
      select: { startDate: true, endDate: true },
    });
    if (overlap) return fail("OVERLAP", `Dates overlap an existing request (${overlap.startDate.toISOString().slice(8, 10)}-${overlap.endDate.toISOString().slice(8, 10)}).`);
    const stages = stageRows(targetRole, employee.managerId);
    const created = await prisma.$transaction(async (transaction) => {
      const request = await transaction.leaveRequest.create({
        data: {
          id: randomUUID(), employeeId: employee.id, type: parsed.data.type as LeaveType, startDate: start, endDate: end, days, reason: parsed.data.reason,
        },
        select: { id: true },
      });
      await transaction.leaveApproval.createMany({
        data: stages.map((stage) => ({ id: randomUUID(), leaveRequestId: request.id, stage })),
      });
      await transaction.auditLog.create({ data: { action: AuditAction.LEAVE_REQUESTED, success: true, actorId: actorResult.data.id, subjectId: targetUserId, metadata: { requestId: request.id, type: parsed.data.type, days, createdForEmployee: Boolean(parsed.data.employeeId) } } });
      return request;
    });
    revalidatePath("/leave");
    revalidatePath("/manager");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return ok({ id: created.id });
  } catch (error) {
    console.error("Leave request creation failed:", error);
    return fail("SERVER_ERROR", "Leave request could not be created. Please try again.");
  }
}

export async function listLeaveRequests(input: unknown = {}): Promise<LeaveResult<{ requests: ReturnType<typeof serializeRequest>[]; balance: Awaited<ReturnType<typeof annualBalance>> | null }>> {
  try {
    const actorResult = await activeActor();
    if (!actorResult.ok) return actorResult;
    const parsed = filterSchema.safeParse(input);
    if (!parsed.success) return fail("VALIDATION", "Invalid leave filters.");
    const employee = await ownEmployee(actorResult.data.id);
    if (!employee && actorResult.data.role !== Role.HR_ADMIN && actorResult.data.role !== Role.SUPER_ADMIN) return fail("PROFILE_MISSING", "Your employee profile is missing.");
    if (actorResult.data.role === Role.EMPLOYEE && parsed.data.view !== "own") return fail("FORBIDDEN", "You don't have permission to view this leave list.");
    if (actorResult.data.role === Role.MANAGER && parsed.data.view === "all") return fail("FORBIDDEN", "You don't have permission to view all leave requests.");
    if ((actorResult.data.role === Role.HR_ADMIN || actorResult.data.role === Role.SUPER_ADMIN) && parsed.data.view === "team") return fail("FORBIDDEN", "You don't have permission to view team requests.");
    if (parsed.data.view === "team" && actorResult.data.role !== Role.MANAGER) return fail("FORBIDDEN", "You don't have permission to view team requests.");
    if (parsed.data.view === "all" && actorResult.data.role !== Role.HR_ADMIN && actorResult.data.role !== Role.SUPER_ADMIN) return fail("FORBIDDEN", "You don't have permission to view all leave requests.");
    const where: Record<string, unknown> = {
      ...(parsed.data.status === "ALL" ? {} : { status: parsed.data.status as LeaveRequestStatus }),
      ...(parsed.data.from || parsed.data.to ? {
        startDate: { ...(parsed.data.to ? { lte: dateOnly(parsed.data.to) } : {}) },
        endDate: { ...(parsed.data.from ? { gte: dateOnly(parsed.data.from) } : {}) },
      } : {}),
      ...(parsed.data.departmentId ? { employee: { departmentId: parsed.data.departmentId } } : {}),
    };
    if (parsed.data.view === "own" || actorResult.data.role === Role.EMPLOYEE) where.employeeId = employee?.id;
    if (parsed.data.view === "team" && actorResult.data.role === Role.MANAGER) where.OR = [{ employeeId: employee?.id }, { employee: { managerId: employee?.id } }];
    const requests = await prisma.leaveRequest.findMany({
      where,
      include: { employee: { select: { userId: true, user: { select: { name: true, role: true } }, department: { select: { name: true } } } }, approvals: { include: { approver: { select: { name: true } } }, orderBy: { stage: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    const balance = employee ? await annualBalance(employee.id) : null;
    return ok({ requests: requests.map((request) => serializeRequest(request, actorResult.data, employee?.id ?? null)), balance });
  } catch (error) {
    console.error("Leave request listing failed:", error);
    return fail("SERVER_ERROR", "Leave requests could not be loaded. Please try again.");
  }
}

function serializeRequest(request: {
  id: string; employeeId: string; startDate: Date; endDate: Date; days: number; type: LeaveType; reason: string; status: LeaveRequestStatus; cancelledAt: Date | null;
  employee: { userId: string; user: { name: string; role: Role }; department: { name: string } };
  approvals: { stage: LeaveApprovalStage; status: LeaveApprovalStatus; approver: { name: string } | null; approverId: string | null; decidedAt: Date | null }[];
}, actor: Actor, actorEmployeeId: string | null) {
  const visible = canSeeReason(actor, request);
  const managerApproval = request.approvals.find((approval) => approval.stage === LeaveApprovalStage.MANAGER);
  const hrApproval = request.approvals.find((approval) => approval.stage === LeaveApprovalStage.HR);
  const canApproveManager = actor.role === Role.MANAGER && request.status === LeaveRequestStatus.PENDING && request.employee.userId !== actor.id && request.employeeId !== actorEmployeeId && Boolean(managerApproval && managerApproval.status === LeaveApprovalStatus.PENDING);
  const canApproveHr = (actor.role === Role.HR_ADMIN || actor.role === Role.SUPER_ADMIN) && request.status === LeaveRequestStatus.PENDING && request.employee.userId !== actor.id && Boolean(hrApproval && hrApproval.status === LeaveApprovalStatus.PENDING) && (request.employee.user.role !== Role.EMPLOYEE || managerApproval?.status === LeaveApprovalStatus.APPROVED);
  return {
    id: request.id, employeeName: request.employee.user.name, employeeRole: request.employee.user.role, departmentName: request.employee.department.name,
    employeeId: request.employeeId, type: request.type, startDate: request.startDate.toISOString().slice(0, 10), endDate: request.endDate.toISOString().slice(0, 10), days: request.days,
    reason: visible ? request.reason : null, status: request.status, cancelledAt: request.cancelledAt?.toISOString() ?? null,
    approvals: request.approvals.map(approvalLabel), canApprove: canApproveManager || canApproveHr,
    actionReason: request.employee.userId === actor.id ? "Your own request" : request.status !== LeaveRequestStatus.PENDING ? "Already decided" : request.employee.user.role === Role.EMPLOYEE && managerApproval?.status !== LeaveApprovalStatus.APPROVED ? "Waiting for manager" : "Waiting for HR",
    canCancel: request.employee.userId === actor.id && request.status === LeaveRequestStatus.PENDING,
  };
}

export async function decideLeaveRequest(input: unknown): Promise<LeaveResult> {
  try {
    const actorResult = await activeActor();
    if (!actorResult.ok) return actorResult;
    const parsed = decisionSchema.safeParse(input);
    if (!parsed.success) return fail("VALIDATION", "A rejection requires a valid decision.");
    if (parsed.data.decision === "REJECTED" && !parsed.data.comment) return fail("COMMENT_REQUIRED", "Please add a comment when rejecting a request.");
    const request = await prisma.leaveRequest.findUnique({ where: { id: parsed.data.id }, include: { employee: { select: { id: true, userId: true, managerId: true, user: { select: { role: true } } } }, approvals: true } });
    if (!request) return fail("NOT_FOUND", "Leave request was not found.");
    if (request.employee.userId === actorResult.data.id) return fail("SELF_APPROVAL", "You cannot approve or reject your own request.");
    const stage = actorResult.data.role === Role.MANAGER ? LeaveApprovalStage.MANAGER : LeaveApprovalStage.HR;
    const approval = request.approvals.find((item) => item.stage === stage);
    if (!approval) return fail("NOT_ASSIGNED", "You don't have permission to approve this request.");
    if (approval.status !== LeaveApprovalStatus.PENDING) return fail("ALREADY_DECIDED", "This request was already decided.");
    if (stage === LeaveApprovalStage.MANAGER && request.employee.managerId !== (await ownEmployee(actorResult.data.id))?.id) return fail("OUT_OF_SCOPE", "You can only decide requests from your direct reports.");
    if (stage === LeaveApprovalStage.HR) {
      if (actorResult.data.role !== Role.HR_ADMIN && actorResult.data.role !== Role.SUPER_ADMIN) return fail("FORBIDDEN", "You don't have permission to approve this request.");
      if (request.employee.user.role === Role.EMPLOYEE && request.approvals.find((item) => item.stage === LeaveApprovalStage.MANAGER)?.status !== LeaveApprovalStatus.APPROVED) return fail("WAITING_MANAGER", "The manager must approve this request first.");
      if (request.employee.user.role === Role.HR_ADMIN && actorResult.data.role === Role.HR_ADMIN) {
        const activeOtherHr = await prisma.user.count({ where: { role: Role.HR_ADMIN, status: UserStatus.ACTIVE, id: { not: request.employee.userId } } });
        if (!activeOtherHr) return fail("SUPER_ADMIN_REQUIRED", "No other active HR Admin is available; a Super Admin must approve this request.");
      }
    }
    const nextStatus = parsed.data.decision === "REJECTED" ? LeaveRequestStatus.REJECTED : request.approvals.every((item) => item.id === approval.id || item.status === LeaveApprovalStatus.APPROVED) ? LeaveRequestStatus.APPROVED : LeaveRequestStatus.PENDING;
    await prisma.$transaction(async (transaction) => {
      const updated = await transaction.leaveApproval.updateMany({ where: { id: approval.id, status: LeaveApprovalStatus.PENDING }, data: { status: parsed.data.decision as LeaveApprovalStatus, approverId: actorResult.data.id, comment: parsed.data.comment ?? null, decidedAt: new Date() } });
      if (updated.count !== 1) throw new Error("ALREADY_DECIDED");
      await transaction.leaveRequest.update({ where: { id: request.id }, data: { status: nextStatus } });
      await transaction.auditLog.create({ data: { action: parsed.data.decision === "REJECTED" ? AuditAction.LEAVE_REJECTED : AuditAction.LEAVE_APPROVED, success: true, actorId: actorResult.data.id, subjectId: request.employee.userId, metadata: { requestId: request.id, stage, comment: parsed.data.comment ?? null } } });
    });
    revalidatePath("/leave");
    revalidatePath("/manager");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return ok(undefined);
  } catch (error) {
    if (error instanceof Error && error.message === "ALREADY_DECIDED") return fail("ALREADY_DECIDED", "This request was already decided by another approver.");
    console.error("Leave decision failed:", error);
    return fail("SERVER_ERROR", "The leave decision could not be saved. Please try again.");
  }
}

export async function cancelLeaveRequest(input: unknown): Promise<LeaveResult> {
  try {
    const actorResult = await activeActor();
    if (!actorResult.ok) return actorResult;
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return fail("VALIDATION", "Invalid leave request.");
    const request = await prisma.leaveRequest.findUnique({ where: { id: parsed.data.id }, include: { employee: { select: { userId: true } } } });
    if (!request || request.employee.userId !== actorResult.data.id) return fail("FORBIDDEN", "You can only cancel your own request.");
    if (request.status !== LeaveRequestStatus.PENDING) return fail("NOT_PENDING", "Only pending requests can be cancelled.");
    await prisma.$transaction(async (transaction) => {
      await transaction.leaveRequest.updateMany({ where: { id: request.id, status: LeaveRequestStatus.PENDING }, data: { status: LeaveRequestStatus.CANCELLED, cancelledAt: new Date() } });
      await transaction.auditLog.create({ data: { action: AuditAction.LEAVE_CANCELLED, success: true, actorId: actorResult.data.id, subjectId: actorResult.data.id, metadata: { requestId: request.id } } });
    });
    revalidatePath("/leave");
    revalidatePath("/manager");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return ok(undefined);
  } catch (error) {
    console.error("Leave cancellation failed:", error);
    return fail("SERVER_ERROR", "The leave request could not be cancelled.");
  }
}

export async function getLeaveInboxCount(): Promise<LeaveResult<number>> {
  try {
    const actorResult = await activeActor();
    if (!actorResult.ok) return actorResult;
    const employee = await ownEmployee(actorResult.data.id);
    if (actorResult.data.role === Role.MANAGER && employee) return ok(await prisma.leaveApproval.count({ where: { stage: LeaveApprovalStage.MANAGER, status: LeaveApprovalStatus.PENDING, leaveRequest: { employee: { managerId: employee.id }, status: LeaveRequestStatus.PENDING } } }));
    if (actorResult.data.role === Role.HR_ADMIN || actorResult.data.role === Role.SUPER_ADMIN) return ok(await prisma.leaveApproval.count({ where: { stage: LeaveApprovalStage.HR, status: LeaveApprovalStatus.PENDING, leaveRequest: { status: LeaveRequestStatus.PENDING, employee: { userId: { not: actorResult.data.id } } } } }));
    return ok(0);
  } catch (error) {
    console.error("Leave inbox count failed:", error);
    return fail("SERVER_ERROR", "Leave count unavailable.");
  }
}

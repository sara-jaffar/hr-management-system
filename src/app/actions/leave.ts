"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { LeaveApprovalStatus, LeaveRequestStatus, LeaveType } from "@/generated/prisma/enums";
import { requireSession } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

const createLeaveSchema = z.object({
  startDate: z.string().date(),
  endDate: z.string().date(),
  leaveType: z.enum(["ANNUAL", "SICK", "PERSONAL", "UNPAID"]),
  reason: z.string().trim().min(3).max(500),
});

const decisionSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
});

function finalStatus(managerApproval: LeaveApprovalStatus, hrApproval: LeaveApprovalStatus): LeaveRequestStatus {
  if (managerApproval === LeaveApprovalStatus.REJECTED || hrApproval === LeaveApprovalStatus.REJECTED) {
    return LeaveRequestStatus.REJECTED;
  }
  if (managerApproval === LeaveApprovalStatus.APPROVED && hrApproval === LeaveApprovalStatus.APPROVED) {
    return LeaveRequestStatus.APPROVED;
  }
  return LeaveRequestStatus.PENDING;
}

function leaveDays(startDate: Date, endDate: Date): number {
  return Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
}

async function currentEmployee(userId: string) {
  const employee = await prisma.employee.findUnique({
    where: { userId },
    select: { id: true, managerId: true, user: { select: { role: true } } },
  });
  if (!employee) throw new Error("Your user account does not have an employee profile.");
  return employee;
}

export async function createLeaveRequest(input: unknown) {
  const session = await requireSession();
  if (session.user.role === "SUPER_ADMIN" || session.user.role === "HR_ADMIN") {
    throw new Error("Only employees and managers can submit leave requests.");
  }
  const parsed = createLeaveSchema.safeParse(input);
  if (!parsed.success || parsed.data.endDate < parsed.data.startDate) {
    throw new Error("Enter a valid leave date range and reason.");
  }
  if (parsed.data.startDate.slice(0, 4) !== parsed.data.endDate.slice(0, 4)) {
    throw new Error("Leave requests must stay within one calendar year.");
  }
  const employee = await currentEmployee(session.user.id);
  const year = Number(parsed.data.startDate.slice(0, 4));
  const yearStart = new Date(`${year}-01-01T00:00:00.000Z`);
  const nextYear = new Date(`${year + 1}-01-01T00:00:00.000Z`);
  const existing = await prisma.leaveRequest.findMany({
    where: { employeeId: employee.id, startDate: { gte: yearStart, lt: nextYear }, status: { not: LeaveRequestStatus.REJECTED } },
    select: { startDate: true, endDate: true },
  });
  const usedDays = existing.reduce((total, request) => total + leaveDays(request.startDate, request.endDate), 0);
  const requestedDays = leaveDays(new Date(`${parsed.data.startDate}T00:00:00.000Z`), new Date(`${parsed.data.endDate}T00:00:00.000Z`));
  if (usedDays + requestedDays > 30) {
    throw new Error(`You have ${Math.max(0, 30 - usedDays)} leave days remaining this year.`);
  }
  const managerRequest = session.user.role === "MANAGER";
  const leave = await prisma.leaveRequest.create({
    data: {
      id: randomUUID(),
      employeeId: employee.id,
      startDate: new Date(`${parsed.data.startDate}T00:00:00.000Z`),
      endDate: new Date(`${parsed.data.endDate}T00:00:00.000Z`),
      leaveType: parsed.data.leaveType as LeaveType,
      reason: parsed.data.reason,
      managerApproval: managerRequest ? LeaveApprovalStatus.APPROVED : LeaveApprovalStatus.PENDING,
    },
  });
  return { id: leave.id };
}

export async function listLeaveRequests() {
  const session = await requireSession();
  const employee =
    session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN"
      ? null
      : await currentEmployee(session.user.id);
  const where =
    session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN"
      ? {}
      : session.user.role === "MANAGER"
        ? { OR: [{ employeeId: employee?.id }, { employee: { managerId: employee?.id } }] }
        : { employeeId: employee?.id };

  const requests = await prisma.leaveRequest.findMany({
    where,
    include: { employee: { include: { user: { select: { name: true, role: true } } } } },
    orderBy: { createdAt: "desc" },
  });
  const balanceEmployeeId = employee?.id ?? (session.user.role === "HR_ADMIN" ? null : undefined);
  const annualRequests = balanceEmployeeId
    ? await prisma.leaveRequest.findMany({
        where: {
          employeeId: balanceEmployeeId,
          leaveType: { not: LeaveType.SICK },
          startDate: { gte: new Date(`${new Date().getUTCFullYear()}-01-01T00:00:00.000Z`) },
          endDate: { lt: new Date(`${new Date().getUTCFullYear() + 1}-01-01T00:00:00.000Z`) },
          status: { not: LeaveRequestStatus.REJECTED },
        },
        select: { startDate: true, endDate: true },
      })
    : [];
  const annualUsedDays = annualRequests.reduce((total, request) => total + leaveDays(request.startDate, request.endDate), 0);
  return {
    annualLeaveRemaining: Math.max(0, 30 - annualUsedDays),
    requests: requests.map((request) => ({
    id: request.id,
    employeeName: request.employee.user.name,
    employeeRole: request.employee.user.role,
    startDate: request.startDate.toISOString().slice(0, 10),
    endDate: request.endDate.toISOString().slice(0, 10),
    reason: request.reason,
    leaveType: request.leaveType,
    status: request.status,
    managerApproval: request.managerApproval,
    hrApproval: request.hrApproval,
    canApproveManager: session.user.role === "MANAGER" && request.employee.managerId === employee?.id && request.managerApproval === "PENDING",
    canApproveHr: (session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN") && request.hrApproval === "PENDING" && (request.employee.user.role === "MANAGER" || request.managerApproval === "APPROVED"),
    managerLabel: request.employee.user.role === "MANAGER" ? "Not required" : request.managerApproval === "APPROVED" ? "Approved" : request.managerApproval === "REJECTED" ? "Rejected" : "Waiting for manager",
    hrLabel: request.hrApproval === "APPROVED" ? "Approved" : request.hrApproval === "REJECTED" ? "Rejected" : "Waiting for HR",
    leaveTypeLabel: request.leaveType === "ANNUAL" ? "Annual leave" : request.leaveType === "SICK" ? "Sick leave" : request.leaveType === "PERSONAL" ? "Personal leave" : "Unpaid leave",
    })),
  };
}

export async function decideLeaveRequest(input: unknown) {
  const session = await requireSession();
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid leave decision.");
  const request = await prisma.leaveRequest.findUnique({
    where: { id: parsed.data.id },
    include: { employee: { select: { id: true, managerId: true, user: { select: { role: true } } } } },
  });
  if (!request) throw new Error("Leave request was not found.");

  const updates: {
    managerApproval?: LeaveApprovalStatus;
    hrApproval?: LeaveApprovalStatus;
    managerApprovedById?: string;
    hrApprovedById?: string;
  } = {};
  if (session.user.role === "MANAGER") {
    const manager = await currentEmployee(session.user.id);
    if (request.employee.managerId !== manager.id || request.managerApproval !== "PENDING") {
      throw new Error("You can only decide pending requests from your direct reports.");
    }
    updates.managerApproval = parsed.data.decision as LeaveApprovalStatus;
    updates.managerApprovedById = session.user.id;
  } else if (session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN") {
    if (request.hrApproval !== "PENDING") throw new Error("This HR decision has already been recorded.");
    if (request.employee.user.role !== "MANAGER" && request.managerApproval !== LeaveApprovalStatus.APPROVED) {
      throw new Error("The manager must approve this employee request first.");
    }
    updates.hrApproval = parsed.data.decision as LeaveApprovalStatus;
    updates.hrApprovedById = session.user.id;
  } else {
    throw new Error("You are not authorized to approve leave requests.");
  }

  const managerApproval = updates.managerApproval ?? request.managerApproval;
  const hrApproval = updates.hrApproval ?? request.hrApproval;
  const status = finalStatus(managerApproval, hrApproval);
  await prisma.$transaction(async (transaction) => {
    await transaction.leaveRequest.update({
      where: { id: request.id },
      data: { ...updates, status },
    });
    if (status === LeaveRequestStatus.APPROVED) {
      await transaction.employee.update({
        where: { id: request.employeeId },
        data: { status: "ON_LEAVE" },
      });
    }
  });
  return { success: true as const };
}

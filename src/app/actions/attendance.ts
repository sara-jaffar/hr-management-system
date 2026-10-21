"use server";

import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AttendanceSource, AttendanceStatus } from "@/generated/prisma/enums";
import { recordDeniedAccess } from "@/lib/access-audit";
import { requirePermission, requireSession, type UserRole } from "@/lib/auth-authorization";
import {
  attendanceCorrectionSchema,
  attendanceListSchema,
  attendanceRecordIdSchema,
} from "@/lib/attendance-schemas";
import { prisma } from "@/lib/prisma";

function utcDate(now: Date): Date {
  return new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

function serializeRecord(record: {
  id: string;
  employeeId: string;
  date: Date;
  clockIn: Date | null;
  clockOut: Date | null;
  status: AttendanceStatus;
  source: AttendanceSource;
}) {
  return {
    ...record,
    date: record.date.toISOString().slice(0, 10),
    clockIn: record.clockIn?.toISOString() ?? null,
    clockOut: record.clockOut?.toISOString() ?? null,
  };
}

async function employeeForSession(userId: string) {
  const employee = await prisma.employee.findFirst({
    where: { userId, deletedAt: null },
    select: { id: true },
  });
  if (!employee) {
    throw new Error("Your user account does not have an employee profile.");
  }
  return employee;
}

async function attendanceScope(role: UserRole, userId: string) {
  if (role === "SUPER_ADMIN" || role === "HR_ADMIN") return {};
  const employee = await employeeForSession(userId);
  if (role === "EMPLOYEE") return { employeeId: employee.id };
  return { employee: { managerId: employee.id } };
}

async function requireListPermission(role: UserRole) {
  const permission =
    role === "EMPLOYEE"
      ? "attendance:view-own"
      : role === "MANAGER"
        ? "attendance:view-direct-reports"
        : "attendance:view-all";
  return requirePermission(permission);
}

const attendanceSelect = {
  id: true,
  employeeId: true,
  date: true,
  clockIn: true,
  clockOut: true,
  status: true,
  source: true,
} as const;

export async function listAttendance(input: unknown) {
  const parsed = attendanceListSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid attendance filters.");

  const session = await requireSession();
  await requireListPermission(session.user.role);
  const scope = await attendanceScope(session.user.role, session.user.id);
  const records = await prisma.attendanceRecord.findMany({
    where: {
      ...scope,
      ...(parsed.data.date
        ? { date: new Date(`${parsed.data.date}T00:00:00.000Z`) }
        : {}),
    },
    orderBy: [{ date: "desc" }, { clockIn: "desc" }],
    select: attendanceSelect,
  });
  return records.map(serializeRecord);
}

export async function clockIn() {
  const session = await requirePermission("attendance:clock-own");
  const employee = await employeeForSession(session.user.id);
  const now = new Date();
  const date = utcDate(now);

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date } },
    select: { id: true, clockOut: true },
  });
  if (existing?.clockOut === null) {
    throw new Error("You already have an open attendance record for today.");
  }
  if (existing) {
    throw new Error("You already have a completed attendance record for today.");
  }

  try {
    const record = await prisma.attendanceRecord.create({
      data: {
        employeeId: employee.id,
        date,
        clockIn: now,
        status: AttendanceStatus.PRESENT,
        source: AttendanceSource.SELF_SERVICE,
      },
      select: attendanceSelect,
    });
    return serializeRecord(record);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new Error("Your attendance record was created by another request. Refresh and try again.");
    }
    throw error;
  }
}

export async function clockOut() {
  const session = await requirePermission("attendance:clock-own");
  const employee = await employeeForSession(session.user.id);
  const now = new Date();
  const date = utcDate(now);

  const openRecord = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date } },
    select: { id: true, clockIn: true, clockOut: true },
  });
  if (!openRecord || !openRecord.clockIn || openRecord.clockOut) {
    throw new Error("You do not have an open attendance record for today.");
  }

  const record = await prisma.attendanceRecord.update({
    where: { id: openRecord.id },
    data: { clockOut: now },
    select: attendanceSelect,
  });
  return serializeRecord(record);
}

export async function correctAttendance(input: unknown) {
  const session = await requirePermission("attendance:manage");
  const parsed = attendanceCorrectionSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid attendance correction.");

  if (session.user.role !== "SUPER_ADMIN" && session.user.role !== "HR_ADMIN") {
    await recordDeniedAccess(await headers(), {
      actorId: session.user.id,
      permission: "attendance:correction",
      path: `/attendance/${parsed.data.recordId}`,
    });
    throw new Error("Only HR administrators can correct attendance records.");
  }

  const record = await prisma.attendanceRecord.findUnique({
    where: { id: parsed.data.recordId },
    select: { id: true, employeeId: true },
  });
  if (!record) throw new Error("Attendance record was not found.");

  const corrected = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.attendanceRecord.update({
      where: { id: record.id },
      data: {
        status: parsed.data.status,
        clockIn: parsed.data.clockIn,
        clockOut: parsed.data.clockOut,
        source: AttendanceSource.MANUAL,
      },
      select: attendanceSelect,
    });
    await transaction.auditLog.create({
      data: {
        action: AuditAction.ATTENDANCE_CORRECTED,
        success: true,
        actorId: session.user.id,
        metadata: {
          attendanceRecordId: record.id,
          reason: parsed.data.reason,
        },
      },
    });
    return updated;
  });

  return serializeRecord(corrected);
}

export async function getAttendanceRecord(input: unknown) {
  const parsed = attendanceRecordIdSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid attendance record identifier.");
  const session = await requireSession();
  await requireListPermission(session.user.role);
  const record = await prisma.attendanceRecord.findFirst({
    where: {
      id: parsed.data.recordId,
      ...await attendanceScope(session.user.role, session.user.id),
    },
    select: attendanceSelect,
  });
  if (!record) throw new Error("Attendance record was not found.");
  return serializeRecord(record);
}

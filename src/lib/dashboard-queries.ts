import "server-only";
import type { ApplicationStage, AttendanceStatus, AuditAction } from "@/generated/prisma/enums";
import { getRecruitmentInboxCounts } from "@/app/actions/recruitment-inbox";
import { requireRole } from "@/lib/auth-authorization";
import { parseExtractedCv } from "@/lib/cv-schema";
import { prisma } from "@/lib/prisma";
import { listMyJobRequests } from "@/lib/recruitment-queries";
import { feedbackDueFor, visibleMatch } from "@/lib/recruitment-scope";
import { asStrings } from "@/lib/score";

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

// Same "today" convention the rest of the app uses for @db.Date columns.
export function startOfToday(): Date {
  return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
}
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

type StatusRow = { date: Date; status: AttendanceStatus; _count: { _all: number } };

export type TrendDay = { key: string; label: string; present: number; recorded: number; rate: number | null };

function buildTrend(rows: StatusRow[], expected: number, from: Date, days = 7): TrendDay[] {
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(from, i);
    const key = dayKey(d);
    const todays = rows.filter((r) => dayKey(r.date) === key);
    const recorded = todays.reduce((s, r) => s + r._count._all, 0);
    const present = todays
      .filter((r) => r.status === "PRESENT" || r.status === "LATE")
      .reduce((s, r) => s + r._count._all, 0);
    return {
      key,
      label: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
      present,
      recorded,
      rate: recorded === 0 || expected === 0 ? null : Math.min(100, Math.round((present / expected) * 100)),
    };
  });
}

export type AttendanceSummary = {
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  notRecorded: number;
  expected: number;
  rate: number;
};

function leaveStageLabel(approvals: { stage: "MANAGER" | "HR"; status: "PENDING" | "APPROVED" | "REJECTED" }[]) {
  const manager = approvals.find((a) => a.stage === "MANAGER");
  const hr = approvals.find((a) => a.stage === "HR");
  if (manager?.status === "PENDING") return "Awaiting manager";
  if (hr?.status === "PENDING") return "Awaiting HR";
  return "In review";
}

function candidateName(extracted: unknown, fileName: string): string {
  try {
    return parseExtractedCv(extracted).contact.name ?? fileName;
  } catch {
    return fileName;
  }
}

export type LeaveRow = {
  id: string;
  name: string;
  department?: string;
  type: string;
  startDate: Date;
  endDate: Date;
  days: number;
  stage?: string;
};

export type InterviewRow = {
  id: string;
  candidate: string;
  job: string;
  interviewer: string;
  scheduledAt: Date;
  mode: string;
};

export type OfferRow = {
  id: string;
  candidate: string;
  job: string;
  daysWaiting: number;
  href: string;
};

const ACTIVITY_ACTIONS: AuditAction[] = [
  "EMPLOYEE_CREATED",
  "EMPLOYEE_UPDATED",
  "EMPLOYEE_DEACTIVATED",
  "DEPARTMENT_CREATED",
  "DEPARTMENT_UPDATED",
  "ATTENDANCE_CORRECTED",
  "LEAVE_REQUESTED",
  "LEAVE_APPROVED",
  "LEAVE_REJECTED",
  "INVITE_CREATED",
];

export const ACTIVITY_LABEL: Partial<Record<AuditAction, string>> = {
  EMPLOYEE_CREATED: "added an employee",
  EMPLOYEE_UPDATED: "updated an employee",
  EMPLOYEE_DEACTIVATED: "deactivated an employee",
  DEPARTMENT_CREATED: "created a department",
  DEPARTMENT_UPDATED: "updated a department",
  ATTENDANCE_CORRECTED: "corrected attendance",
  LEAVE_REQUESTED: "requested leave",
  LEAVE_APPROVED: "approved a leave request",
  LEAVE_REJECTED: "rejected a leave request",
  INVITE_CREATED: "invited a user",
};

export const PIPELINE_STAGES: ApplicationStage[] = ["SUGGESTED", "SHORTLISTED", "INTERVIEWING", "OFFERED", "HIRED"];

/* ------------------------------------------------------------------ */
/* HR overview                                                         */
/* ------------------------------------------------------------------ */

export async function getHrOverview() {
  const session = await requireRole(["HR_ADMIN"]);
  const today = startOfToday();
  const trendFrom = addDays(today, -6);
  const now = new Date();
  const activeEmployee = { deletedAt: null, status: "ACTIVE" as const };

  const [
    statusGroups,
    departments,
    attendanceToday,
    attendanceTrend,
    pendingLeaveCount,
    pendingLeave,
    onLeaveToday,
    leaveOut,
    jobStatusGroups,
    openJobs,
    pipelineGroups,
    hiredLast30,
    upcomingInterviews,
    overdueInterviews,
    incompleteProfiles,
    newJoiners,
    activity,
    inbox,
    offersWaiting,
  ] = await Promise.all([
    prisma.employee.groupBy({ by: ["status"], where: { deletedAt: null }, _count: { _all: true } }),
    prisma.department.findMany({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        manager: { select: { user: { select: { name: true } } } },
        _count: { select: { employees: { where: { deletedAt: null, status: { not: "TERMINATED" } } } } },
      },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["status"],
      where: { date: today, employee: activeEmployee },
      _count: { _all: true },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["date", "status"],
      where: { date: { gte: trendFrom, lte: today }, employee: activeEmployee },
      _count: { _all: true },
    }),
    prisma.leaveRequest.count({
      where: {
        status: "PENDING",
        approvals: { some: { stage: "HR", status: "PENDING" } },
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: "PENDING",
        approvals: { some: { stage: "HR", status: "PENDING" } },
      },
      orderBy: { createdAt: "asc" },
      take: 5,
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        days: true,
        approvals: { select: { stage: true, status: true } },
        employee: { select: { department: { select: { name: true } }, user: { select: { name: true } } } },
      },
    }),
    prisma.leaveRequest.count({
      where: { status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
    }),
    prisma.leaveRequest.findMany({
      where: { status: "APPROVED", endDate: { gte: today }, startDate: { lte: addDays(today, 7) } },
      orderBy: { startDate: "asc" },
      take: 6,
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        days: true,
        employee: { select: { department: { select: { name: true } }, user: { select: { name: true } } } },
      },
    }),
    prisma.jobPosting.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.jobPosting.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        headcount: true,
        department: { select: { name: true } },
        // People already hired for another job are not counted as candidates.
        _count: { select: { matches: { where: visibleMatch } } },
      },
    }),
    prisma.jobMatch.groupBy({
      by: ["stage"],
      where: { job: { status: "OPEN" }, ...visibleMatch },
      _count: { _all: true },
    }),
    prisma.jobMatch.count({ where: { stage: "HIRED", stageUpdatedAt: { gte: addDays(now, -30) } } }),
    prisma.interview.findMany({
      where: { status: "SCHEDULED", scheduledAt: { gte: now } },
      orderBy: { scheduledAt: "asc" },
      take: 5,
      select: {
        id: true,
        scheduledAt: true,
        mode: true,
        interviewer: { select: { name: true } },
        match: { select: { candidate: { select: { fileName: true, extracted: true } }, job: { select: { title: true } } } },
      },
    }),
    // Only the interviews THIS user has to give feedback on, never someone else's.
    prisma.interview.count({ where: feedbackDueFor(session.user.id, now) }),
    prisma.employee.count({
      where: { ...activeEmployee, user: { OR: [{ profile: { is: null } }, { profile: { completedAt: null } }] } },
    }),
    prisma.employee.findMany({
      where: { deletedAt: null, startDate: { gte: addDays(today, -30) } },
      orderBy: { startDate: "desc" },
      take: 5,
      select: {
        id: true,
        startDate: true,
        department: { select: { name: true } },
        position: { select: { title: true } },
        user: { select: { name: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { success: true, action: { in: ACTIVITY_ACTIONS } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } },
    }),
    getRecruitmentInboxCounts(),
    // Offers sent and still unanswered, oldest first.
    prisma.jobMatch.findMany({
      where: { stage: "OFFERED", job: { status: { in: ["OPEN", "CLOSED"] } } },
      orderBy: { stageUpdatedAt: "asc" },
      take: 5,
      select: {
        id: true,
        stageUpdatedAt: true,
        candidate: { select: { fileName: true, extracted: true } },
        job: { select: { id: true, title: true } },
      },
    }),
  ]);

  /* headcount */
  const countOf = (s: string) => statusGroups.find((g) => g.status === s)?._count._all ?? 0;
  const active = countOf("ACTIVE");
  const onLeaveStatus = countOf("ON_LEAVE");
  const headcount = { active, onLeave: onLeaveStatus, terminated: countOf("TERMINATED"), total: active + onLeaveStatus };

  /* attendance today */
  const att = (s: AttendanceStatus) => attendanceToday.find((g) => g.status === s)?._count._all ?? 0;
  const recorded = attendanceToday.reduce((s, g) => s + g._count._all, 0);
  const attendance: AttendanceSummary = {
    present: att("PRESENT"),
    late: att("LATE"),
    absent: att("ABSENT"),
    onLeave: 0,
    notRecorded: Math.max(0, active - recorded),
    expected: active,
    rate: active === 0 ? 0 : Math.round(((att("PRESENT") + att("LATE")) / active) * 100),
  };

  /* jobs */
  const jobCount = (s: string) => jobStatusGroups.find((g) => g.status === s)?._count._all ?? 0;
  const openJobList = openJobs;
  const openHeadcount = (await prisma.jobPosting.aggregate({ where: { status: "OPEN" }, _sum: { headcount: true } }))._sum
    .headcount ?? 0;

  const pipeline = PIPELINE_STAGES.map((stage) => ({
    stage,
    count: pipelineGroups.find((g) => g.stage === stage)?._count._all ?? 0,
  }));

  return {
    userName: session.user.name,
    today,
    headcount,
    departments: departments.map((d) => ({
      id: d.id,
      name: d.name,
      manager: d.manager?.user.name ?? null,
      count: d._count.employees,
    })),
    attendance,
    trend: buildTrend(attendanceTrend, active, trendFrom),
    leave: {
      pending: pendingLeaveCount,
      onLeaveToday,
      pendingList: pendingLeave.map<LeaveRow>((l) => ({
        id: l.id,
        name: l.employee.user.name,
        department: l.employee.department.name,
        type: l.type,
        startDate: l.startDate,
        endDate: l.endDate,
        days: l.days,
        stage: leaveStageLabel(l.approvals),
      })),
      outList: leaveOut.map<LeaveRow>((l) => ({
        id: l.id,
        name: l.employee.user.name,
        department: l.employee.department.name,
        type: l.type,
        startDate: l.startDate,
        endDate: l.endDate,
        days: l.days,
      })),
    },
    recruitment: {
      open: jobCount("OPEN"),
      requested: jobCount("REQUESTED"),
      openHeadcount,
      hiredLast30,
      pipeline,
      openJobList: openJobList.map((j) => ({
        id: j.id,
        title: j.title,
        department: j.department?.name ?? null,
        headcount: j.headcount,
        candidates: j._count.matches,
      })),
      upcomingInterviews: upcomingInterviews.map<InterviewRow>((i) => ({
        id: i.id,
        candidate: candidateName(i.match.candidate.extracted, i.match.candidate.fileName),
        job: i.match.job.title,
        interviewer: i.interviewer.name,
        scheduledAt: i.scheduledAt,
        mode: i.mode,
      })),
      overdueInterviews,
      inbox,
      offersWaiting: offersWaiting.map<OfferRow>((o) => ({
        id: o.id,
        candidate: candidateName(o.candidate.extracted, o.candidate.fileName),
        job: o.job.title,
        daysWaiting: Math.max(0, Math.floor((now.getTime() - o.stageUpdatedAt.getTime()) / 86_400_000)),
        href: `/recruitment/${o.job.id}`,
      })),
    },
    people: {
      incompleteProfiles,
      departmentsWithoutManager: departments.filter((d) => !d.manager).length,
      newJoiners: newJoiners.map((e) => ({
        id: e.id,
        name: e.user.name,
        position: e.position.title,
        department: e.department.name,
        startDate: e.startDate,
      })),
    },
    activity: activity.map((a) => ({
      id: a.id,
      actor: a.actor?.name ?? "System",
      label: ACTIVITY_LABEL[a.action] ?? a.action.toLowerCase().replaceAll("_", " "),
      at: a.createdAt,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Manager overview                                                    */
/* ------------------------------------------------------------------ */

export type RosterStatus = "PRESENT" | "LATE" | "ABSENT" | "ON_LEAVE" | "NOT_RECORDED";

export async function getManagerOverview() {
  const session = await requireRole(["MANAGER"]);
  const today = startOfToday();
  const trendFrom = addDays(today, -6);
  const now = new Date();

  const manager = await prisma.employee.findFirst({
    where: { userId: session.user.id, deletedAt: null },
    select: {
      id: true,
      department: { select: { name: true } },
      managedDepartment: { select: { name: true } },
    },
  });

  if (!manager) return { userName: session.user.name, today, manager: null as null };

  const team = await prisma.employee.findMany({
    where: { managerId: manager.id, deletedAt: null },
    orderBy: { user: { name: "asc" } },
    select: {
      id: true,
      status: true,
      startDate: true,
      position: { select: { title: true } },
      user: {
        select: {
          name: true,
          email: true,
          profile: { select: { skills: true, totalExperienceYears: true, completedAt: true } },
        },
      },
    },
  });

  const teamIds = team.map((m) => m.id);
  const activeIds = team.filter((m) => m.status !== "TERMINATED").map((m) => m.id);

  const [
    attendanceToday,
    attendanceTrend,
    pendingLeaveCount,
    pendingLeave,
    onLeaveNow,
    upcomingLeave,
    jobRequests,
    myInterviews,
    overdueInterviews,
    inbox,
  ] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { employeeId: { in: activeIds }, date: today },
      select: { employeeId: true, status: true, clockIn: true },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["date", "status"],
      where: { employeeId: { in: activeIds }, date: { gte: trendFrom, lte: today } },
      _count: { _all: true },
    }),
    prisma.leaveRequest.count({
      where: {
        employeeId: { in: teamIds },
        status: "PENDING",
        approvals: { some: { stage: "MANAGER", status: "PENDING" } },
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: teamIds },
        status: "PENDING",
        approvals: { some: { stage: "MANAGER", status: "PENDING" } },
      },
      orderBy: { createdAt: "asc" },
      take: 5,
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        days: true,
        approvals: { select: { stage: true, status: true } },
        employee: { select: { user: { select: { name: true } } } },
      },
    }),
    prisma.leaveRequest.findMany({
      where: { employeeId: { in: teamIds }, status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
      select: { employeeId: true },
    }),
    prisma.leaveRequest.findMany({
      where: { employeeId: { in: teamIds }, status: "APPROVED", endDate: { gte: today }, startDate: { lte: addDays(today, 30) } },
      orderBy: { startDate: "asc" },
      take: 6,
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        days: true,
        employee: { select: { user: { select: { name: true } } } },
      },
    }),
    listMyJobRequests(),
    prisma.interview.findMany({
      where: { interviewerId: session.user.id, status: "SCHEDULED", scheduledAt: { gte: now } },
      orderBy: { scheduledAt: "asc" },
      take: 5,
      select: {
        id: true,
        scheduledAt: true,
        mode: true,
        interviewer: { select: { name: true } },
        match: { select: { candidate: { select: { fileName: true, extracted: true } }, job: { select: { title: true } } } },
      },
    }),
    prisma.interview.count({ where: feedbackDueFor(session.user.id, now) }),
    getRecruitmentInboxCounts(),
  ]);

  /* roster */
  const attendanceByEmployee = new Map(attendanceToday.map((a) => [a.employeeId, a]));
  const onLeaveSet = new Set(onLeaveNow.map((l) => l.employeeId));
  const roster = team.map((m) => {
    const rec = attendanceByEmployee.get(m.id);
    const status: RosterStatus = onLeaveSet.has(m.id)
      ? "ON_LEAVE"
      : rec
        ? rec.status
        : "NOT_RECORDED";
    return {
      id: m.id,
      name: m.user.name,
      email: m.user.email,
      position: m.position.title,
      status,
      clockIn: rec?.clockIn ?? null,
      profileComplete: Boolean(m.user.profile?.completedAt),
    };
  });

  const count = (s: RosterStatus) => roster.filter((r) => r.status === s).length;
  const expected = roster.filter((r) => r.status !== "ON_LEAVE").length;
  const present = count("PRESENT") + count("LATE");

  /* skills */
  const skillCounts = new Map<string, number>();
  for (const m of team) {
    for (const s of asStrings(m.user.profile?.skills)) {
      skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
    }
  }
  const topSkills = [...skillCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([skill, n]) => ({ skill, count: n }));

  return {
    userName: session.user.name,
    today,
    manager: {
      departmentName: manager.managedDepartment?.name ?? manager.department.name,
    },
    teamSize: team.length,
    roster,
    attendance: {
      present: count("PRESENT"),
      late: count("LATE"),
      absent: count("ABSENT"),
      onLeave: count("ON_LEAVE"),
      notRecorded: count("NOT_RECORDED"),
      expected,
      rate: expected === 0 ? 0 : Math.round((present / expected) * 100),
    } satisfies AttendanceSummary,
    trend: buildTrend(attendanceTrend, activeIds.length, trendFrom),
    leave: {
      pending: pendingLeaveCount,
      pendingList: pendingLeave.map<LeaveRow>((l) => ({
        id: l.id,
        name: l.employee.user.name,
        type: l.type,
        startDate: l.startDate,
        endDate: l.endDate,
        days: l.days,
        stage: leaveStageLabel(l.approvals),
      })),
      upcomingList: upcomingLeave.map<LeaveRow>((l) => ({
        id: l.id,
        name: l.employee.user.name,
        type: l.type,
        startDate: l.startDate,
        endDate: l.endDate,
        days: l.days,
      })),
    },
    recruitment: {
      requests: jobRequests.slice(0, 5),
      activeRequests: jobRequests.filter((j) => j.status === "OPEN" || j.status === "REQUESTED").length,
      interviews: myInterviews.map<InterviewRow>((i) => ({
        id: i.id,
        candidate: candidateName(i.match.candidate.extracted, i.match.candidate.fileName),
        job: i.match.job.title,
        interviewer: i.interviewer.name,
        scheduledAt: i.scheduledAt,
        mode: i.mode,
      })),
      overdueInterviews,
      inbox,
    },
    people: {
      incompleteProfiles: roster.filter((r) => !r.profileComplete).length,
      topSkills,
    },
  };
}
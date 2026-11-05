import "server-only";
import type {
  ApplicationStage,
  InterviewMode,
  InterviewRecommendation,
  InterviewStatus,
  JobStatus,
  ManagerDecision,
  UserStatus,
} from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth-authorization";
import type { Prisma } from "@/generated/prisma/client";
import { parseExtractedCv, type ExtractedCv } from "@/lib/cv-schema";
import { prisma } from "@/lib/prisma";
import { reviewState, type ReviewState } from "@/lib/recruitment-process";
import { asStrings, scoreMatch, type Band, type Breakdown } from "@/lib/score";

// A manager owns the candidates of the jobs in the department they manage.
const managedBy = (userId: string) => ({
  department: { deletedAt: null, manager: { userId, deletedAt: null } },
});

export type InterviewItem = {
  id: string;
  matchId: string;
  interviewerId: string;
  interviewerName: string;
  scheduledAt: string; // ISO, formatted in the browser so it shows the viewer's own time zone
  durationMin: number;
  mode: InterviewMode;
  locationOrLink: string | null;
  status: InterviewStatus;
  rating: number | null;
  recommendation: InterviewRecommendation | null;
  feedback: string | null;
  cancelReason: string | null;
  completedAt: string | null;
};

export type InterviewerOption = { id: string; name: string; role: string };

export type SlotItem = {
  id: string;
  startsAt: string;
  durationMin: number;
  mode: InterviewMode;
  locationOrLink: string | null;
};

type InterviewRow = {
  id: string;
  matchId: string;
  interviewerId: string;
  interviewer: { name: string };
  scheduledAt: Date;
  durationMin: number;
  mode: InterviewMode;
  locationOrLink: string | null;
  status: InterviewStatus;
  rating: number | null;
  recommendation: InterviewRecommendation | null;
  feedback: string | null;
  cancelReason: string | null;
  completedAt: Date | null;
};

function toItem(row: InterviewRow): InterviewItem {
  return {
    id: row.id,
    matchId: row.matchId,
    interviewerId: row.interviewerId,
    interviewerName: row.interviewer.name,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMin: row.durationMin,
    mode: row.mode,
    locationOrLink: row.locationOrLink,
    status: row.status,
    rating: row.rating,
    recommendation: row.recommendation,
    feedback: row.feedback,
    cancelReason: row.cancelReason,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function toSlot(row: {
  id: string;
  startsAt: Date;
  durationMin: number;
  mode: InterviewMode;
  locationOrLink: string | null;
}): SlotItem {
  return {
    id: row.id,
    startsAt: row.startsAt.toISOString(),
    durationMin: row.durationMin,
    mode: row.mode,
    locationOrLink: row.locationOrLink,
  };
}

// ---------------------------------------------------------------------------
// HR: everything the candidate page needs to run the process
// ---------------------------------------------------------------------------

export type ReviewInfo = {
  managerName: string | null; // null: no manager to review (job has no department, or the department has none)
  decision: ManagerDecision | null;
  note: string | null;
  scheduleNote: string | null;
  slots: SlotItem[];
  offerDecision: "ACCEPTED" | "DECLINED" | null;
  offerNote: string | null;
};

export type PanelData = {
  interviews: InterviewItem[];
  interviewerOptions: InterviewerOption[];
  defaultInterviewerId: string | null;
  review: ReviewInfo;
  headcount: number;
  hiredCount: number;
  hiredUser: { id: string; name: string; email: string; status: UserStatus } | null;
  // Set when hiring will put the person straight into a department and position.
  placement: { departmentName: string; positionTitle: string } | null;
};

export async function getPipelinePanel(matchId: string, jobId: string): Promise<PanelData | null> {
  await requirePermission("recruitment:manage");

  const [match, hiredCount, users] = await Promise.all([
    prisma.jobMatch.findUnique({
      where: { id: matchId },
      select: {
        managerDecision: true,
        managerNote: true,
        scheduleNote: true,
        offerDecision: true,
        offerNote: true,
        slots: { where: { status: "PROPOSED" }, orderBy: { startsAt: "asc" } },
        hiredUser: { select: { id: true, name: true, email: true, status: true } },
        interviews: {
          orderBy: { scheduledAt: "desc" },
          include: { interviewer: { select: { name: true } } },
        },
        job: {
          select: {
            headcount: true,
            departmentId: true,
            department: {
              select: {
                name: true,
                deletedAt: true,
                manager: {
                  select: { userId: true, deletedAt: true, user: { select: { name: true, role: true, status: true } } },
                },
              },
            },
            position: { select: { title: true, deletedAt: true, departmentId: true } },
          },
        },
      },
    }),
    prisma.jobMatch.count({ where: { jobId, stage: "HIRED" } }),
    prisma.user.findMany({
      where: { status: "ACTIVE", role: { in: ["MANAGER", "HR_ADMIN"] } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
  ]);
  if (!match) return null;

  const { department, position } = match.job;
  const placement =
    department && !department.deletedAt && position && !position.deletedAt && position.departmentId === match.job.departmentId
      ? { departmentName: department.name, positionTitle: position.title }
      : null;

  const manager = department && !department.deletedAt ? department.manager : null;
  const reviewer =
    manager && !manager.deletedAt && manager.user.role === "MANAGER" && manager.user.status === "ACTIVE" ? manager : null;
  const defaultInterviewerId = users.some((u) => u.id === reviewer?.userId) ? (reviewer?.userId ?? null) : null;

  return {
    interviews: match.interviews.map(toItem),
    interviewerOptions: users,
    defaultInterviewerId,
    review: {
      managerName: reviewer?.user.name ?? null,
      decision: match.managerDecision,
      note: match.managerNote,
      scheduleNote: match.scheduleNote,
      slots: match.slots.map(toSlot),
      offerDecision: match.offerDecision,
      offerNote: match.offerNote,
    },
    headcount: match.job.headcount,
    hiredCount,
    hiredUser: match.hiredUser,
    placement,
  };
}

// ---------------------------------------------------------------------------
// Manager: review shortlisted candidates of their own department
// ---------------------------------------------------------------------------

export type ReviewRow = {
  matchId: string;
  jobTitle: string;
  candidateName: string;
  score: number;
  band: Band;
  state: ReviewState;
  stage: ApplicationStage;
  decision: ManagerDecision | null;
  updatedAt: string;
};

export async function listMyReviews(): Promise<ReviewRow[]> {
  const session = await requirePermission("recruitment:review");
  const jobScope: Prisma.JobPostingWhereInput =
    session.user.role === "HR_ADMIN"
      ? { status: { in: ["OPEN", "CLOSED"] } }
      : { status: { in: ["OPEN", "CLOSED"] }, ...managedBy(session.user.id) };
  const matches = await prisma.jobMatch.findMany({
    where: {
      stage: { not: "SUGGESTED" },
      job: jobScope,
    },
    orderBy: { stageUpdatedAt: "desc" },
    take: 200,
    select: {
      id: true,
      stage: true,
      managerDecision: true,
      stageUpdatedAt: true,
      _count: { select: { slots: { where: { status: "PROPOSED" } } } },
      job: { select: { title: true, requiredSkills: true, niceToHave: true, minYears: true } },
      candidate: { select: { fileName: true, extracted: true } },
    },
  });

  const rows: ReviewRow[] = [];
  for (const m of matches) {
    const state = reviewState(m.stage, m.managerDecision, m._count.slots);
    if (!state) continue;
    const profile = parseExtractedCv(m.candidate.extracted);
    const result = scoreMatch(profile, {
      requiredSkills: asStrings(m.job.requiredSkills),
      niceToHave: asStrings(m.job.niceToHave),
      minYears: m.job.minYears,
    });
    rows.push({
      matchId: m.id,
      jobTitle: m.job.title,
      candidateName: profile.contact.name ?? m.candidate.fileName,
      score: result.score,
      band: result.band,
      state,
      stage: m.stage,
      decision: m.managerDecision,
      updatedAt: m.stageUpdatedAt.toISOString(),
    });
  }
  return rows;
}

export type ReviewDetail = {
  matchId: string;
  stage: ApplicationStage;
  state: ReviewState;
  decision: ManagerDecision | null;
  managerNote: string | null;
  scheduleNote: string | null;
  offerDecision: "ACCEPTED" | "DECLINED" | null;
  offerNote: string | null;
  slots: SlotItem[];
  interview: {
    id: string;
    scheduledAt: string;
    status: InterviewStatus;
    mode: InterviewMode;
    durationMin: number;
    locationOrLink: string | null;
    interviewerName: string;
    mine: boolean;
  } | null;
  job: { id: string; title: string; status: JobStatus };
  candidate: {
    candidateId: string;
    displayName: string;
    fileName: string;
    hasFile: boolean;
    profile: ExtractedCv;
    score: number;
    band: Band;
    breakdown: Breakdown;
  };
};

export async function getReviewDetail(matchId: string): Promise<ReviewDetail | null> {
  const session = await requirePermission("recruitment:review");
  const row = await prisma.jobMatch.findFirst({
    where: {
      id: matchId,
      stage: { not: "SUGGESTED" },
      job:
        session.user.role === "HR_ADMIN"
          ? { status: { in: ["OPEN", "CLOSED"] } }
          : managedBy(session.user.id),
    },
    select: {
      id: true,
      stage: true,
      managerDecision: true,
      managerNote: true,
      scheduleNote: true,
      offerDecision: true,
      offerNote: true,
      slots: { where: { status: "PROPOSED" }, orderBy: { startsAt: "asc" } },
      interviews: {
        where: { status: { not: "CANCELLED" } },
        orderBy: { scheduledAt: "desc" },
        take: 1,
        select: {
          id: true,
          scheduledAt: true,
          status: true,
          mode: true,
          durationMin: true,
          locationOrLink: true,
          interviewerId: true,
          interviewer: { select: { name: true } },
        },
      },
      job: { select: { id: true, title: true, status: true, requiredSkills: true, niceToHave: true, minYears: true } },
      candidate: { select: { id: true, fileName: true, extracted: true, file: { select: { candidateId: true } } } },
    },
  });
  if (!row) return null;

  const state = reviewState(row.stage, row.managerDecision, row.slots.length);
  if (!state) return null;

  const profile = parseExtractedCv(row.candidate.extracted);
  const result = scoreMatch(profile, {
    requiredSkills: asStrings(row.job.requiredSkills),
    niceToHave: asStrings(row.job.niceToHave),
    minYears: row.job.minYears,
  });
  const safeProfile: ExtractedCv =
    session.user.role === "HR_ADMIN"
      ? profile
      : {
          ...profile,
          contact: { name: profile.contact.name, email: null, phone: null, location: null, links: [] },
        };
  const interview = row.interviews[0] ?? null;

  return {
    matchId: row.id,
    stage: row.stage,
    state,
    decision: row.managerDecision,
    managerNote: row.managerNote,
    scheduleNote: row.scheduleNote,
    offerDecision: row.offerDecision,
    offerNote: row.offerNote,
    slots: row.slots.map(toSlot),
    interview: interview
      ? {
          id: interview.id,
          scheduledAt: interview.scheduledAt.toISOString(),
          status: interview.status,
          mode: interview.mode,
          durationMin: interview.durationMin,
          locationOrLink: interview.locationOrLink,
          interviewerName: interview.interviewer.name,
          mine: interview.interviewerId === session.user.id,
        }
      : null,
    job: { id: row.job.id, title: row.job.title, status: row.job.status },
    candidate: {
      candidateId: row.candidate.id,
      displayName: profile.contact.name ?? row.candidate.fileName,
      fileName: row.candidate.fileName,
      hasFile: row.candidate.file !== null,
      profile: safeProfile,
      score: result.score,
      band: result.band,
      breakdown: result.breakdown,
    },
  };
}

// ---------------------------------------------------------------------------
// Interviewer: only interviews assigned to the signed-in user
// ---------------------------------------------------------------------------

export type MyInterviewRow = {
  id: string;
  status: InterviewStatus;
  scheduledAt: string;
  durationMin: number;
  mode: InterviewMode;
  jobTitle: string;
  candidateName: string;
};

export async function listMyInterviews(): Promise<MyInterviewRow[]> {
  const session = await requirePermission("recruitment:interview");
  const rows = await prisma.interview.findMany({
    where: { interviewerId: session.user.id },
    orderBy: { scheduledAt: "asc" },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      durationMin: true,
      mode: true,
      match: {
        select: {
          job: { select: { title: true } },
          candidate: { select: { fileName: true, extracted: true } },
        },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    scheduledAt: r.scheduledAt.toISOString(),
    durationMin: r.durationMin,
    mode: r.mode,
    jobTitle: r.match.job.title,
    candidateName: parseExtractedCv(r.match.candidate.extracted).contact.name ?? r.match.candidate.fileName,
  }));
}

export type MyInterviewDetail = {
  interview: InterviewItem;
  job: { id: string; title: string };
  candidate: {
    id: string;
    displayName: string;
    hasFile: boolean;
    profile: ExtractedCv;
    score: number;
    band: Band;
    breakdown: Breakdown;
  };
};

export async function getMyInterview(interviewId: string): Promise<MyInterviewDetail | null> {
  const session = await requirePermission("recruitment:interview");
  const row = await prisma.interview.findFirst({
    where: { id: interviewId, interviewerId: session.user.id },
    include: {
      interviewer: { select: { name: true } },
      match: {
        select: {
          job: { select: { id: true, title: true, requiredSkills: true, niceToHave: true, minYears: true } },
          candidate: {
            select: { id: true, fileName: true, extracted: true, file: { select: { candidateId: true } } },
          },
        },
      },
    },
  });
  if (!row) return null;

  const { job, candidate } = row.match;
  const profile = parseExtractedCv(candidate.extracted);
  const result = scoreMatch(profile, {
    requiredSkills: asStrings(job.requiredSkills),
    niceToHave: asStrings(job.niceToHave),
    minYears: job.minYears,
  });

  return {
    interview: toItem(row),
    job: { id: job.id, title: job.title },
    candidate: {
      id: candidate.id,
      displayName: profile.contact.name ?? candidate.fileName,
      hasFile: candidate.file !== null,
      profile,
      score: result.score,
      band: result.band,
      breakdown: result.breakdown,
    },
  };
}
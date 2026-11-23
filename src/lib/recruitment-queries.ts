import "server-only";
import type { ApplicationStage, JobStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth-authorization";
import { parseExtractedCv, CURRENT_EXTRACTION_VERSION, type ExtractedCv } from "@/lib/cv-schema";
import { prisma } from "@/lib/prisma";
import { visibleMatch } from "@/lib/recruitment-scope";
import { asStrings, scoreMatch, type Band, type Breakdown } from "@/lib/score";

export type JobSummary = {
  id: string;
  title: string;
  description: string | null;
  status: JobStatus;
  minYears: number;
  headcount: number;
  requiredSkills: string[];
  departmentName: string | null;
  rejectionReason: string | null;
  requestedByName: string | null;
  createdAt: Date;
  candidateCount: number;
  inPipelineCount: number; // shortlisted or further
  topScore: number | null;
};

// HR view: every job, including manager requests waiting for a decision.
// People who were already hired (for another job) are not counted as candidates.
export async function listJobs(): Promise<JobSummary[]> {
  await requirePermission("recruitment:view");
  const jobs = await prisma.jobPosting.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      department: { select: { name: true } },
      _count: { select: { matches: { where: visibleMatch } } },
      matches: { where: visibleMatch, orderBy: { score: "desc" }, take: 1, select: { score: true } },
    },
  });

  const pipelineCounts = await prisma.jobMatch.groupBy({
    by: ["jobId"],
    where: { stage: { notIn: ["SUGGESTED", "REJECTED", "WITHDRAWN"] }, ...visibleMatch },
    _count: { _all: true },
  });
  const inPipeline = new Map(pipelineCounts.map((g) => [g.jobId, g._count._all]));

  // Requester names, only needed for requests still waiting for a decision.
  const requesterIds = [...new Set(jobs.filter((j) => j.status === "REQUESTED").map((j) => j.createdById))];
  const requesters = requesterIds.length
    ? await prisma.user.findMany({ where: { id: { in: requesterIds } }, select: { id: true, name: true } })
    : [];
  const requesterName = new Map(requesters.map((u) => [u.id, u.name]));

  return jobs.map((j) => ({
    id: j.id,
    title: j.title,
    description: j.description,
    status: j.status,
    minYears: j.minYears,
    headcount: j.headcount,
    requiredSkills: asStrings(j.requiredSkills),
    departmentName: j.department?.name ?? null,
    rejectionReason: j.rejectionReason,
    requestedByName: requesterName.get(j.createdById) ?? null,
    createdAt: j.createdAt,
    candidateCount: j._count.matches,
    inPipelineCount: inPipeline.get(j.id) ?? 0,
    topScore: j.matches[0]?.score ?? null,
  }));
}

export type JobRequestSummary = {
  id: string;
  title: string;
  status: JobStatus;
  headcount: number;
  departmentName: string | null;
  rejectionReason: string | null;
  createdAt: Date;
  decidedAt: Date | null;
};

// Manager view: only the requests this manager created. No candidate data.
export async function listMyJobRequests(): Promise<JobRequestSummary[]> {
  const session = await requirePermission("recruitment:request");
  const jobs = await prisma.jobPosting.findMany({
    where: { createdById: session.user.id },
    orderBy: { createdAt: "desc" },
    include: { department: { select: { name: true } } },
  });
  return jobs.map((j) => ({
    id: j.id,
    title: j.title,
    status: j.status,
    headcount: j.headcount,
    departmentName: j.department?.name ?? null,
    rejectionReason: j.rejectionReason,
    createdAt: j.createdAt,
    decidedAt: j.decidedAt,
  }));
}

export type CandidateRow = {
  matchId: string;
  candidateId: string;
  stage: ApplicationStage;
  fileName: string;
  displayName: string;
  profile: ExtractedCv;
  hasFile: boolean;
  needsReanalysis: boolean;
  score: number;
  band: Band;
  breakdown: Breakdown;
  missing: string[];
  // Only set on a HIRED row: the hired person's account has been deactivated.
  accountDeactivated?: boolean;
};

export type JobDetail = {
  id: string;
  title: string;
  description: string | null;
  status: JobStatus;
  minYears: number;
  headcount: number;
  requiredSkills: string[];
  niceToHave: string[];
  departmentId: string | null;
  departmentName: string | null;
  positionId: string | null;
  positionTitle: string | null;
  rejectionReason: string | null;
  rows: CandidateRow[];
};

export async function getJobDetail(jobId: string): Promise<JobDetail | null> {
  await requirePermission("recruitment:view");
  const job = await prisma.jobPosting.findUnique({
    where: { id: jobId },
    include: {
      department: { select: { name: true } },
      position: { select: { title: true } },
      matches: {
        // The person hired for THIS job stays listed. People hired for other jobs do not.
        where: visibleMatch,
        take: 500,
        include: {
          hiredUser: { select: { status: true } },
          candidate: {
            select: {
              id: true,
              fileName: true,
              extracted: true,
              file: { select: { candidateId: true } },
            },
          },
        },
      },
    },
  });
  if (!job) return null;

  const criteria = {
    requiredSkills: asStrings(job.requiredSkills),
    niceToHave: asStrings(job.niceToHave),
    minYears: job.minYears,
  };

  // Scores are recomputed on read, so the breakdown always matches the current rules.
  const rows: CandidateRow[] = job.matches.map((m) => {
    const profile = parseExtractedCv(m.candidate.extracted);
    const result = scoreMatch(profile, criteria);
    return {
      matchId: m.id,
      candidateId: m.candidate.id,
      stage: m.stage,
      fileName: m.candidate.fileName,
      displayName: profile.contact.name ?? m.candidate.fileName,
      profile,
      hasFile: m.candidate.file !== null,
      needsReanalysis: profile.schemaVersion < CURRENT_EXTRACTION_VERSION,
      score: result.score,
      band: result.band,
      breakdown: result.breakdown,
      missing: result.missing,
      accountDeactivated: m.hiredUser?.status === "DISABLED",
    };
  });
  rows.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));

  return {
    id: job.id,
    title: job.title,
    description: job.description,
    status: job.status,
    minYears: job.minYears,
    headcount: job.headcount,
    requiredSkills: criteria.requiredSkills,
    niceToHave: criteria.niceToHave,
    departmentId: job.departmentId,
    departmentName: job.department?.name ?? null,
    positionId: job.positionId,
    positionTitle: job.position?.title ?? null,
    rejectionReason: job.rejectionReason,
    rows,
  };
}

export type StageHistoryItem = {
  id: string;
  from: ApplicationStage;
  to: ApplicationStage;
  byName: string;
  note: string | null;
  at: Date;
};

export type CandidateDetail = {
  job: { id: string; title: string; status: JobStatus };
  row: CandidateRow;
  history: StageHistoryItem[];
  otherJobs: { jobId: string; title: string; score: number; band: Band }[];
};

export async function getCandidateDetail(jobId: string, candidateId: string): Promise<CandidateDetail | null> {
  await requirePermission("recruitment:view");
  const [candidate, jobs, match, hiredCount] = await Promise.all([
    prisma.candidate.findUnique({
      where: { id: candidateId },
      select: { id: true, fileName: true, extracted: true, file: { select: { candidateId: true } } },
    }),
    prisma.jobPosting.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.jobMatch.findUnique({
      where: { jobId_candidateId: { jobId, candidateId } },
      include: { events: { orderBy: { createdAt: "desc" }, take: 30 } },
    }),
    prisma.jobMatch.count({ where: { candidateId, stage: "HIRED" } }),
  ]);
  const job = jobs.find((j) => j.id === jobId);
  // No match row means the job never opened for this candidate (for example it was closed
  // when the CV arrived). Reopening the job creates the row, so treat it as not found.
  if (!candidate || !job || !match) return null;
  // Someone hired for another job is an employee now, not a candidate for this one.
  if (match.stage !== "HIRED" && hiredCount > 0) return null;

  const profile = parseExtractedCv(candidate.extracted);
  const criteriaOf = (j: (typeof jobs)[number]) => ({
    requiredSkills: asStrings(j.requiredSkills),
    niceToHave: asStrings(j.niceToHave),
    minYears: j.minYears,
  });

  const result = scoreMatch(profile, criteriaOf(job));
  const row: CandidateRow = {
    matchId: match.id,
    candidateId: candidate.id,
    stage: match.stage,
    fileName: candidate.fileName,
    displayName: profile.contact.name ?? candidate.fileName,
    profile,
    hasFile: candidate.file !== null,
    needsReanalysis: profile.schemaVersion < CURRENT_EXTRACTION_VERSION,
    score: result.score,
    band: result.band,
    breakdown: result.breakdown,
    missing: result.missing,
  };

  const actorIds = [...new Set(match.events.map((e) => e.byUserId))];
  const actors = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })
    : [];
  const actorName = new Map(actors.map((u) => [u.id, u.name]));

  const history: StageHistoryItem[] = match.events.map((e) => ({
    id: e.id,
    from: e.fromStage,
    to: e.toStage,
    byName: actorName.get(e.byUserId) ?? "Unknown user",
    note: e.note,
    at: e.createdAt,
  }));

  // Only jobs that are or were really open make sense as alternatives.
  // A hired person has no alternatives.
  const otherJobs: CandidateDetail["otherJobs"] =
    match.stage === "HIRED"
      ? []
      : jobs
          .filter((j) => j.id !== job.id && (j.status === "OPEN" || j.status === "CLOSED"))
          .map((j) => {
            const r = scoreMatch(profile, criteriaOf(j));
            return { jobId: j.id, title: j.title, score: r.score, band: r.band };
          })
          .sort((a, b) => b.score - a.score);

  return { job: { id: job.id, title: job.title, status: job.status }, row, history, otherJobs };
}

export type DepartmentOption = {
  id: string;
  name: string;
  positions: { id: string; title: string }[];
};

const departmentSelect = {
  id: true,
  name: true,
  positions: { where: { deletedAt: null }, orderBy: { title: "asc" as const }, select: { id: true, title: true } },
};

// HR: every department, for the job form.
export async function listDepartmentOptions(): Promise<DepartmentOption[]> {
  await requirePermission("recruitment:manage");
  return prisma.department.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    select: departmentSelect,
  });
}

// Manager: only the department they manage (null if they manage none).
export async function getMyDepartmentOption(): Promise<DepartmentOption | null> {
  const session = await requirePermission("recruitment:request");
  return prisma.department.findFirst({
    where: { deletedAt: null, manager: { userId: session.user.id } },
    select: departmentSelect,
  });
}
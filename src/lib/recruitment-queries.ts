import "server-only";
import { requirePermission } from "@/lib/auth-authorization";
import { parseExtractedCv, CURRENT_EXTRACTION_VERSION, type ExtractedCv } from "@/lib/cv-schema";
import { prisma } from "@/lib/prisma";
import { asStrings, scoreMatch, type Band, type Breakdown } from "@/lib/score";

export type JobSummary = {
  id: string;
  title: string;
  status: "OPEN" | "CLOSED";
  minYears: number;
  requiredSkills: string[];
  candidateCount: number;
  topScore: number | null;
};

export async function listJobs(): Promise<JobSummary[]> {
  await requirePermission("recruitment:view");
  const jobs = await prisma.jobPosting.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { matches: true } },
      matches: { orderBy: { score: "desc" }, take: 1, select: { score: true } },
    },
  });
  return jobs.map((j) => ({
    id: j.id,
    title: j.title,
    status: j.status,
    minYears: j.minYears,
    requiredSkills: asStrings(j.requiredSkills),
    candidateCount: j._count.matches,
    topScore: j.matches[0]?.score ?? null,
  }));
}

export type CandidateRow = {
  candidateId: string;
  fileName: string;
  displayName: string;
  profile: ExtractedCv;
  hasFile: boolean;
  needsReanalysis: boolean;
  score: number;
  band: Band;
  breakdown: Breakdown;
  missing: string[];
};

export type JobDetail = {
  id: string;
  title: string;
  description: string | null;
  status: "OPEN" | "CLOSED";
  minYears: number;
  requiredSkills: string[];
  niceToHave: string[];
  rows: CandidateRow[];
};

export async function getJobDetail(jobId: string): Promise<JobDetail | null> {
  await requirePermission("recruitment:view");
  const job = await prisma.jobPosting.findUnique({
    where: { id: jobId },
    include: {
      matches: {
        take: 500,
        include: {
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
      candidateId: m.candidate.id,
      fileName: m.candidate.fileName,
      displayName: profile.contact.name ?? m.candidate.fileName,
      profile,
      hasFile: m.candidate.file !== null,
      needsReanalysis: profile.schemaVersion < CURRENT_EXTRACTION_VERSION,
      score: result.score,
      band: result.band,
      breakdown: result.breakdown,
      missing: result.missing,
    };
  });
  rows.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));

  return {
    id: job.id,
    title: job.title,
    description: job.description,
    status: job.status,
    minYears: job.minYears,
    requiredSkills: criteria.requiredSkills,
    niceToHave: criteria.niceToHave,
    rows,
  };
}

export type CandidateDetail = {
  job: { id: string; title: string; status: "OPEN" | "CLOSED" };
  row: CandidateRow;
  otherJobs: { jobId: string; title: string; score: number; band: Band }[];
};

export async function getCandidateDetail(jobId: string, candidateId: string): Promise<CandidateDetail | null> {
  await requirePermission("recruitment:view");
  const [candidate, jobs] = await Promise.all([
    prisma.candidate.findUnique({
      where: { id: candidateId },
      select: { id: true, fileName: true, extracted: true, file: { select: { candidateId: true } } },
    }),
    prisma.jobPosting.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  const job = jobs.find((j) => j.id === jobId);
  if (!candidate || !job) return null;

  const profile = parseExtractedCv(candidate.extracted);
  const criteriaOf = (j: (typeof jobs)[number]) => ({
    requiredSkills: asStrings(j.requiredSkills),
    niceToHave: asStrings(j.niceToHave),
    minYears: j.minYears,
  });

  const result = scoreMatch(profile, criteriaOf(job));
  const row: CandidateRow = {
    candidateId: candidate.id,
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

  const otherJobs = jobs
    .filter((j) => j.id !== job.id)
    .map((j) => {
      const r = scoreMatch(profile, criteriaOf(j));
      return { jobId: j.id, title: j.title, score: r.score, band: r.band };
    })
    .sort((a, b) => b.score - a.score);

  return { job: { id: job.id, title: job.title, status: job.status }, row, otherJobs };
}
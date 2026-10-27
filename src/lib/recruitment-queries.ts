import "server-only";
import { requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { asStrings, toCv } from "@/lib/score";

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

export type JobDetail = {
  id: string;
  title: string;
  description: string | null;
  status: "OPEN" | "CLOSED";
  minYears: number;
  requiredSkills: string[];
  niceToHave: string[];
  rows: {
    candidateId: string;
    fileName: string;
    summary: string;
    years: number;
    score: number;
    matched: string[];
    missing: string[];
    hasFile: boolean;
  }[];
};

export async function getJobDetail(jobId: string): Promise<JobDetail | null> {
  await requirePermission("recruitment:view");
  const job = await prisma.jobPosting.findUnique({
    where: { id: jobId },
    include: {
      matches: {
        orderBy: { score: "desc" },
        include: {
          candidate: {
            select: {
              id: true,
              fileName: true,
              summary: true,
              extracted: true,
              file: { select: { candidateId: true } },
            },
          },
        },
      },
    },
  });
  if (!job) return null;
  return {
    id: job.id,
    title: job.title,
    description: job.description,
    status: job.status,
    minYears: job.minYears,
    requiredSkills: asStrings(job.requiredSkills),
    niceToHave: asStrings(job.niceToHave),
    rows: job.matches.map((m) => ({
      candidateId: m.candidate.id,
      fileName: m.candidate.fileName,
      summary: m.candidate.summary,
      years: toCv(m.candidate.extracted).totalExperienceYears,
      score: m.score,
      matched: asStrings(m.matched),
      missing: asStrings(m.missing),
      hasFile: m.candidate.file !== null,
    })),
  };
}
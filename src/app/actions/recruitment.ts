"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { CURRENT_EXTRACTION_VERSION, parseExtractedCv, type ExtractedCv } from "@/lib/cv-schema";
import { extractCv } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { asStrings, scoreMatch } from "@/lib/score";
import { skillId } from "@/lib/skills";

type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_NEW_CVS_PER_MINUTE = 12; // stays under the free tier's 15 requests per minute

function failure(err: unknown): { ok: false; message: string } {
  if (err instanceof AuthorizationError) return { ok: false, message: err.message };
  // requireSession() uses redirect(), which works by throwing. Never swallow it.
  if (
    typeof err === "object" &&
    err &&
    "digest" in err &&
    String((err as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  ) {
    throw err;
  }
  console.error("[recruitment]", err);
  return { ok: false, message: "Something went wrong. Please try again." };
}

function parseSkills(raw: FormDataEntryValue | null): string[] {
  const seen = new Map<string, string>();
  for (const part of String(raw ?? "").split(/[,،;\n]/)) {
    const skill = part.trim();
    if (skill && !seen.has(skillId(skill))) seen.set(skillId(skill), skill);
  }
  return [...seen.values()].slice(0, 30);
}

const jobSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  minYears: z.coerce.number().int().min(0).max(40),
});

type JobValues = {
  title: string;
  description: string | null;
  minYears: number;
  requiredSkills: string[];
  niceToHave: string[];
};

function parseJobForm(formData: FormData): ActionResult<JobValues> {
  const parsed = jobSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    minYears: formData.get("minYears") || 0,
  });
  const requiredSkills = parseSkills(formData.get("requiredSkills"));
  const niceToHave = parseSkills(formData.get("niceToHave"));
  if (!parsed.success || requiredSkills.length === 0) {
    return { ok: false, message: "Enter a title and at least one required skill." };
  }
  return {
    ok: true,
    data: {
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      minYears: parsed.data.minYears,
      requiredSkills,
      niceToHave,
    },
  };
}

// Re-score every candidate against one job. Plain code, no AI calls.
async function rescoreJob(job: { id: string; requiredSkills: unknown; niceToHave: unknown; minYears: number }) {
  const criteria = {
    requiredSkills: asStrings(job.requiredSkills),
    niceToHave: asStrings(job.niceToHave),
    minYears: job.minYears,
  };
  const candidates = await prisma.candidate.findMany({ select: { id: true, extracted: true } });

  await prisma.$transaction([
    prisma.jobMatch.deleteMany({ where: { jobId: job.id } }),
    prisma.jobMatch.createMany({
      data: candidates.map((c) => {
        const r = scoreMatch(parseExtractedCv(c.extracted), criteria);
        return { jobId: job.id, candidateId: c.id, score: r.score, matched: r.matched, missing: r.missing, niceMatched: r.niceMatched };
      }),
    }),
  ]);
}

// Match one candidate against every open job, plus any job they already have a match in.
async function matchCandidateToJobs(candidateId: string, cv: ExtractedCv) {
  const jobs = await prisma.jobPosting.findMany({
    where: { OR: [{ status: "OPEN" }, { matches: { some: { candidateId } } }] },
    orderBy: { createdAt: "desc" },
  });
  const results: { jobId: string; title: string; score: number }[] = [];

  for (const job of jobs) {
    const r = scoreMatch(cv, {
      requiredSkills: asStrings(job.requiredSkills),
      niceToHave: asStrings(job.niceToHave),
      minYears: job.minYears,
    });
    const values = { score: r.score, matched: r.matched, missing: r.missing, niceMatched: r.niceMatched };
    await prisma.jobMatch.upsert({
      where: { jobId_candidateId: { jobId: job.id, candidateId } },
      create: { jobId: job.id, candidateId, ...values },
      update: values,
    });
    results.push({ jobId: job.id, title: job.title, score: r.score });
  }
  return results.sort((a, b) => b.score - a.score);
}

export async function createJob(formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const parsed = parseJobForm(formData);
    if (!parsed.ok) return parsed;

    const job = await prisma.jobPosting.create({ data: { ...parsed.data, createdById: session.user.id } });
    await rescoreJob(job);

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { id: job.id } };
  } catch (err) {
    return failure(err);
  }
}

export async function updateJob(jobId: string, formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    await requirePermission("recruitment:manage");
    const parsed = parseJobForm(formData);
    if (!parsed.ok) return parsed;

    const job = await prisma.jobPosting.update({ where: { id: jobId }, data: parsed.data });
    await rescoreJob(job);

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { id: job.id } };
  } catch (err) {
    return failure(err);
  }
}

export async function setJobStatus(jobId: string, status: "OPEN" | "CLOSED"): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    const parsed = z.enum(["OPEN", "CLOSED"]).safeParse(status);
    if (!parsed.success) return { ok: false, message: "Invalid status." };

    const job = await prisma.jobPosting.update({ where: { id: jobId }, data: { status: parsed.data } });
    if (parsed.data === "OPEN") await rescoreJob(job); // CVs uploaded while closed were not matched

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function deleteJob(jobId: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    await prisma.jobPosting.delete({ where: { id: jobId } });
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function deleteCandidate(candidateId: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    await prisma.candidate.delete({ where: { id: candidateId } }); // matches and stored PDF cascade
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// Re-score everything with the current rules. Free: no Gemini calls.
export async function rescoreAll(): Promise<ActionResult<{ jobs: number }>> {
  try {
    await requirePermission("recruitment:manage");
    const jobs = await prisma.jobPosting.findMany();
    for (const job of jobs) await rescoreJob(job);
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { jobs: jobs.length } };
  } catch (err) {
    return failure(err);
  }
}

// Re-reads the stored PDF with Gemini. Costs one request.
export async function reanalyzeCandidate(candidateId: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    const file = await prisma.candidateFile.findUnique({ where: { candidateId }, select: { data: true } });
    if (!file) return { ok: false, message: "No stored file for this candidate. Upload the CV again." };

    const extracted = await extractCv(Buffer.from(file.data));
    await prisma.candidate.update({
      where: { id: candidateId },
      data: { extracted: JSON.parse(JSON.stringify(extracted)), summary: extracted.summary },
    });
    await matchCandidateToJobs(candidateId, extracted);

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function analyzeCv(formData: FormData): Promise<
  ActionResult<{ fileName: string; cached: boolean; matches: { jobId: string; title: string; score: number }[] }>
> {
  try {
    const session = await requirePermission("recruitment:manage");

    const file = formData.get("cv");
    if (!(file instanceof File)) return { ok: false, message: "No file received." };
    if (file.size === 0 || file.size > MAX_BYTES) return { ok: false, message: "The PDF must be under 5MB." };

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return { ok: false, message: "Only PDF files are supported." };
    }

    const fileHash = createHash("sha256").update(buffer).digest("hex");
    const existing = await prisma.candidate.findUnique({ where: { fileHash } });
    const existingCv = existing ? parseExtractedCv(existing.extracted) : null;
    const reuse = existingCv !== null && existingCv.schemaVersion >= CURRENT_EXTRACTION_VERSION;

    let candidate = existing;
    let cv = existingCv;

    if (!reuse) {
      const recent = await prisma.candidate.count({
        where: { uploadedById: session.user.id, createdAt: { gte: new Date(Date.now() - 60_000) } },
      });
      if (recent >= MAX_NEW_CVS_PER_MINUTE) {
        return { ok: false, message: "Too many new CVs in the last minute. Wait a moment and try again." };
      }

      const extracted = await extractCv(buffer);
      const data = { extracted: JSON.parse(JSON.stringify(extracted)), summary: extracted.summary };
      if (existing) {
        candidate = await prisma.candidate.update({ where: { id: existing.id }, data });
      } else {
        const fileName = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120) || "cv.pdf";
        candidate = await prisma.candidate.create({ data: { ...data, fileHash, fileName, uploadedById: session.user.id } });
      }
      cv = extracted;
    }
    if (!candidate || !cv) throw new Error("Candidate record missing after analysis");

    const stored = await prisma.candidateFile.findUnique({ where: { candidateId: candidate.id }, select: { candidateId: true } });
    if (!stored) {
      await prisma.candidateFile.create({
        data: { candidateId: candidate.id, data: new Uint8Array(buffer), sizeBytes: buffer.length },
      });
    }

    const matches = await matchCandidateToJobs(candidate.id, cv);
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { fileName: candidate.fileName, cached: reuse, matches } };
  } catch (err) {
    return failure(err);
  }
}
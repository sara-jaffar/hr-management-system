"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { extractCv } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { asStrings, normalizeSkill, scoreMatch, toCv } from "@/lib/score";

type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const MAX_BYTES = 5 * 1024 * 1024;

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
    if (skill && !seen.has(normalizeSkill(skill))) seen.set(normalizeSkill(skill), skill);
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
async function rescoreJob(job: {
  id: string;
  requiredSkills: unknown;
  niceToHave: unknown;
  minYears: number;
}) {
  const requiredSkills = asStrings(job.requiredSkills);
  const niceToHave = asStrings(job.niceToHave);
  const candidates = await prisma.candidate.findMany({ select: { id: true, extracted: true } });

  await prisma.$transaction([
    prisma.jobMatch.deleteMany({ where: { jobId: job.id } }),
    prisma.jobMatch.createMany({
      data: candidates.map((c) => {
        const r = scoreMatch(toCv(c.extracted), { requiredSkills, niceToHave, minYears: job.minYears });
        return {
          jobId: job.id,
          candidateId: c.id,
          score: r.score,
          matched: r.matched,
          missing: r.missing,
          niceMatched: r.niceMatched,
        };
      }),
    }),
  ]);
}

export async function createJob(formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const parsed = parseJobForm(formData);
    if (!parsed.ok) return parsed;

    const job = await prisma.jobPosting.create({
      data: { ...parsed.data, createdById: session.user.id },
    });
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
    // CVs uploaded while the job was closed were not matched to it.
    if (parsed.data === "OPEN") await rescoreJob(job);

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
    // Matches and the stored PDF are removed by the cascade rules in the schema.
    await prisma.candidate.delete({ where: { id: candidateId } });
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function analyzeCv(formData: FormData): Promise<
  ActionResult<{
    fileName: string;
    cached: boolean;
    matches: { jobId: string; title: string; score: number }[];
  }>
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
    let candidate = await prisma.candidate.findUnique({ where: { fileHash } });
    const cached = candidate !== null;

    if (!candidate) {
      const extracted = await extractCv(buffer);
      const fileName = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120) || "cv.pdf";
      candidate = await prisma.candidate.create({
        data: {
          fileHash,
          fileName,
          extracted: JSON.parse(JSON.stringify(extracted)),
          summary: extracted.summary,
          uploadedById: session.user.id,
        },
      });
    }

    // Store the PDF. Also fills the gap for candidates analyzed before file storage existed.
    const stored = await prisma.candidateFile.findUnique({
      where: { candidateId: candidate.id },
      select: { candidateId: true },
    });
    if (!stored) {
      await prisma.candidateFile.create({
        data: { candidateId: candidate.id, data: new Uint8Array(buffer), sizeBytes: buffer.length },
      });
    }

    const cv = toCv(candidate.extracted);
    const jobs = await prisma.jobPosting.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" } });
    const matches: { jobId: string; title: string; score: number }[] = [];

    for (const job of jobs) {
      const r = scoreMatch(cv, {
        requiredSkills: asStrings(job.requiredSkills),
        niceToHave: asStrings(job.niceToHave),
        minYears: job.minYears,
      });
      const values = { score: r.score, matched: r.matched, missing: r.missing, niceMatched: r.niceMatched };
      await prisma.jobMatch.upsert({
        where: { jobId_candidateId: { jobId: job.id, candidateId: candidate.id } },
        create: { jobId: job.id, candidateId: candidate.id, ...values },
        update: values,
      });
      matches.push({ jobId: job.id, title: job.title, score: r.score });
    }

    revalidatePath("/recruitment", "layout");
    matches.sort((a, b) => b.score - a.score);
    return { ok: true, data: { fileName: candidate.fileName, cached, matches } };
  } catch (err) {
    return failure(err);
  }
}
"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { CURRENT_EXTRACTION_VERSION, parseExtractedCv, type ExtractedCv } from "@/lib/cv-schema";
import { extractCv } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { isFormerHire } from "@/lib/recruitment-scope";
import { StageError } from "@/lib/recruitment-stages";
import { moveStage } from "@/lib/recruitment-workflow";
import { asStrings, scoreMatch } from "@/lib/score";
import { skillId } from "@/lib/skills";
import { AuditAction } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { candidateText, embedText } from "@/lib/embeddings";

type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_NEW_CVS_PER_MINUTE = 12; // stays under the free tier's 15 requests per minute

function failure(err: unknown): { ok: false; message: string } {
  if (err instanceof AuthorizationError || err instanceof StageError) {
    return { ok: false, message: err.message };
  }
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

// Embeddings are a bonus: a failure here must never fail the CV upload.
async function safeEmbedding(cv: ExtractedCv): Promise<number[] | undefined> {
  try {
    return (await embedText(candidateText(cv))) ?? undefined;
  } catch (err) {
    console.error("[embedding]", err);
    return undefined;
  }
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
  headcount: z.coerce.number().int().min(1).max(100),
});

type JobValues = {
  title: string;
  description: string | null;
  minYears: number;
  headcount: number;
  requiredSkills: string[];
  niceToHave: string[];
};

function parseJobForm(formData: FormData): ActionResult<JobValues> {
  const parsed = jobSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    minYears: formData.get("minYears") || 0,
    headcount: formData.get("headcount") || 1,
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
      headcount: parsed.data.headcount,
      requiredSkills,
      niceToHave,
    },
  };
}

// Validates the optional department / position on a job form.
// `forcedDepartmentId` is used for manager requests, where the department is not a choice.
async function resolveOrg(
  formData: FormData,
  forcedDepartmentId?: string,
): Promise<ActionResult<{ departmentId: string | null; positionId: string | null }>> {
  const uuid = z.string().uuid();
  const departmentId = forcedDepartmentId ?? (String(formData.get("departmentId") ?? "").trim() || null);
  const positionId = String(formData.get("positionId") ?? "").trim() || null;

  if (departmentId && !uuid.safeParse(departmentId).success) {
    return { ok: false, message: "Choose a valid department." };
  }
  if (positionId && !uuid.safeParse(positionId).success) {
    return { ok: false, message: "Choose a valid position." };
  }
  if (positionId && !departmentId) {
    return { ok: false, message: "Choose a department before choosing a position." };
  }

  if (departmentId) {
    const found = await prisma.department.count({ where: { id: departmentId, deletedAt: null } });
    if (!found) return { ok: false, message: "Department not found." };
  }
  if (positionId && departmentId) {
    const found = await prisma.position.count({ where: { id: positionId, departmentId, deletedAt: null } });
    if (!found) return { ok: false, message: "That position does not belong to the department." };
  }
  return { ok: true, data: { departmentId, positionId } };
}

// Re-score every candidate against one job. Plain code, no AI calls.
// Upsert, never delete: matches now carry pipeline state (stage + history), and a job
// edit or reopen must not wipe who was shortlisted, interviewed or hired.
async function rescoreJob(job: { id: string; requiredSkills: unknown; niceToHave: unknown; minYears: number }) {
  const criteria = {
    requiredSkills: asStrings(job.requiredSkills),
    niceToHave: asStrings(job.niceToHave),
    minYears: job.minYears,
  };
  const candidates = await prisma.candidate.findMany({ select: { id: true, extracted: true } });

  await prisma.$transaction(
    candidates.map((c) => {
      const r = scoreMatch(parseExtractedCv(c.extracted), criteria);
      const values = { score: r.score, matched: r.matched, missing: r.missing, niceMatched: r.niceMatched };
      return prisma.jobMatch.upsert({
        where: { jobId_candidateId: { jobId: job.id, candidateId: c.id } },
        create: { jobId: job.id, candidateId: c.id, ...values },
        update: values, // stage is deliberately untouched
      });
    }),
  );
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

// ---------------------------------------------------------------------------
// Jobs (HR)
// ---------------------------------------------------------------------------

// HR creates a job directly, so it starts OPEN with no approval step.
export async function createJob(formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const parsed = parseJobForm(formData);
    if (!parsed.ok) return parsed;
    const org = await resolveOrg(formData);
    if (!org.ok) return org;

    const job = await prisma.jobPosting.create({
      data: { ...parsed.data, ...org.data, status: "OPEN", createdById: session.user.id },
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

    // Only touch department/position when the form actually sends them,
    // otherwise an edit form without those fields would clear them.
    const touchesOrg = formData.has("departmentId") || formData.has("positionId");
    const org = touchesOrg ? await resolveOrg(formData) : null;
    if (org && !org.ok) return org;

    const job = await prisma.jobPosting.update({
      where: { id: jobId },
      data: { ...parsed.data, ...(org ? org.data : {}) },
    });
    if (job.status === "OPEN") await rescoreJob(job); // requested / closed jobs have no live matches to refresh

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { id: job.id } };
  } catch (err) {
    return failure(err);
  }
}

// Open or close a job. Requested and rejected jobs go through decideJobRequest instead.
export async function setJobStatus(jobId: string, status: "OPEN" | "CLOSED"): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    const parsed = z.enum(["OPEN", "CLOSED"]).safeParse(status);
    if (!parsed.success) return { ok: false, message: "Invalid status." };

    const { count } = await prisma.jobPosting.updateMany({
      where: { id: jobId, status: { in: ["OPEN", "CLOSED"] } },
      data: { status: parsed.data },
    });
    if (count !== 1) {
      return { ok: false, message: "Only open or closed jobs can be changed here. Approve or reject requests first." };
    }

    if (parsed.data === "OPEN") {
      const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } });
      await rescoreJob(job); // CVs uploaded while closed were not matched
    }

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function deleteJob(jobId: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");

    // Deleting a job cascades to its matches and history. Active pipeline work stays
    // protected, but a hire whose person has left (deactivated or terminated) does not.
    const matches = await prisma.jobMatch.findMany({
      where: { jobId, stage: { not: "SUGGESTED" } },
      select: {
        stage: true,
        hiredUser: {
          select: { status: true, employeeProfile: { select: { deletedAt: true, status: true } } },
        },
      },
    });
    const inPipeline = matches.filter((match) => !isFormerHire(match)).length;
    if (inPipeline > 0) {
      return { ok: false, message: "This job has candidates in its pipeline. Close it instead of deleting it." };
    }

    await prisma.jobPosting.delete({ where: { id: jobId } });
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// ---------------------------------------------------------------------------
// Job requests (manager asks, HR decides)
// ---------------------------------------------------------------------------

// Needs the new permission "recruitment:request" (give it to MANAGER in permissions.ts).
export async function createJobRequest(formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requirePermission("recruitment:request");
    const parsed = parseJobForm(formData);
    if (!parsed.ok) return parsed;

    // A manager can only request for the department they manage.
    const department = await prisma.department.findFirst({
      where: { deletedAt: null, manager: { userId: session.user.id } },
      select: { id: true },
    });
    if (!department) return { ok: false, message: "You are not set as the manager of a department." };

    const org = await resolveOrg(formData, department.id);
    if (!org.ok) return org;

    const job = await prisma.jobPosting.create({
      data: { ...parsed.data, ...org.data, status: "REQUESTED", createdById: session.user.id },
    });

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { id: job.id } };
  } catch (err) {
    return failure(err);
  }
}

export async function decideJobRequest(
  jobId: string,
  decision: "APPROVE" | "REJECT",
  reason?: string,
): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const parsed = z.enum(["APPROVE", "REJECT"]).safeParse(decision);
    if (!parsed.success) return { ok: false, message: "Invalid decision." };

    const approve = parsed.data === "APPROVE";
    const cleanReason = reason?.trim().slice(0, 500) ?? "";
    if (!approve && !cleanReason) return { ok: false, message: "Give a reason for rejecting this request." };

    // `status: "REQUESTED"` makes a double click, or a second HR user, harmless.
    const { count } = await prisma.jobPosting.updateMany({
      where: { id: jobId, status: "REQUESTED" },
      data: {
        status: approve ? "OPEN" : "REJECTED",
        approvedById: session.user.id,
        decidedAt: new Date(),
        rejectionReason: approve ? null : cleanReason,
      },
    });
    if (count !== 1) return { ok: false, message: "This request was already decided." };

    if (approve) {
      // Opening the job instantly ranks everyone already in the CV pool against it.
      const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: jobId } });
      await rescoreJob(job);
    }

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

// Stages HR can set directly. INTERVIEWING, OFFERED and HIRED are reached through the
// interview, offer and hire actions, which call moveStage() themselves.
const MANUAL_STAGES = ["SUGGESTED", "SHORTLISTED", "REJECTED", "WITHDRAWN"] as const;

export async function setApplicationStage(matchId: string, to: string, note?: string): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const parsed = z.enum(MANUAL_STAGES).safeParse(to);
    if (!parsed.success) return { ok: false, message: "That stage cannot be set here." };
    const target = parsed.data;

    const cleanNote = note?.trim().slice(0, 500) || undefined;
    if (target === "REJECTED" && !cleanNote) {
      return { ok: false, message: "Give a reason for rejecting this candidate." };
    }

    const match = await prisma.jobMatch.findUnique({
      where: { id: matchId },
      select: { job: { select: { status: true } } },
    });
    if (!match) return { ok: false, message: "Candidate not found for this job." };
    if (target === "SHORTLISTED" && match.job.status !== "OPEN") {
      return { ok: false, message: "Reopen the job before shortlisting candidates." };
    }

    await prisma.$transaction(async (tx) => {
      await moveStage(tx, matchId, target, session.user.id, cleanNote);
      if (target === "REJECTED" || target === "WITHDRAWN") {
        await tx.interview.updateMany({
          where: { matchId, status: "SCHEDULED" },
          data: {
            status: "CANCELLED",
            cancelReason: target === "REJECTED" ? "Candidate rejected" : "Candidate withdrew",
          },
        });
      }
    });

    revalidatePath("/recruitment", "layout");
    revalidatePath("/");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// ---------------------------------------------------------------------------
// Candidates and CVs
// ---------------------------------------------------------------------------

export async function deleteCandidate(candidateId: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");

    // Deleting cascades to matches and history. Block it while the person is being
    // interviewed, has an offer, or is a current hire. Someone who was hired and has
    // since been deactivated or terminated no longer blocks it.
    const open = await prisma.jobMatch.findMany({
      where: { candidateId, stage: { in: ["INTERVIEWING", "OFFERED", "HIRED"] } },
      select: {
        stage: true,
        hiredUser: {
          select: { status: true, employeeProfile: { select: { deletedAt: true, status: true } } },
        },
      },
    });
    const blocking = open.filter((match) => !isFormerHire(match));
    if (blocking.length > 0) {
      const hired = blocking.some((match) => match.stage === "HIRED");
      return {
        ok: false,
        message: hired
          ? "This person is a current employee. Deactivate their account first."
          : "This candidate is in interviews or has an offer. Resolve that first.",
      };
    }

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
    // Only open jobs have live matches. Requested and rejected jobs are skipped.
    const jobs = await prisma.jobPosting.findMany({ where: { status: "OPEN" } });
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
    const session = await requirePermission("recruitment:manage");
    const file = await prisma.candidateFile.findUnique({ where: { candidateId }, select: { data: true } });
    if (!file) return { ok: false, message: "No stored file for this candidate. Upload the CV again." };

    const extracted = await extractCv(Buffer.from(file.data));
    const embedding = await safeEmbedding(extracted);
    await prisma.candidate.update({
      where: { id: candidateId },
      data: {
        extracted: JSON.parse(JSON.stringify(extracted)),
        summary: extracted.summary,
        ...(embedding ? { embedding } : {}),
      },
    });
    await matchCandidateToJobs(candidateId, extracted);
    await audit({
      action: AuditAction.CV_ANALYZED,
      actorId: session.user.id,
      entityType: "Candidate",
      entityId: candidateId,
      metadata: { reanalyzed: true },
    });

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// Same person, different PDF: the email on the CV is the best identity signal we have.
async function findCandidateByEmail(email: string | null | undefined) {
  const clean = email?.trim();
  if (!clean || !clean.includes("@")) return null;
  return prisma.candidate.findFirst({
    where: {
      OR: [
        { extracted: { path: ["contact", "email"], equals: clean } },
        { extracted: { path: ["contact", "email"], equals: clean.toLowerCase() } },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function analyzeCv(formData: FormData): Promise<
  ActionResult<{
    fileName: string;
    cached: boolean;
    mergedWithExisting: boolean;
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
    const existing = await prisma.candidate.findUnique({ where: { fileHash } });
    const existingCv = existing ? parseExtractedCv(existing.extracted) : null;
    const reuse = existingCv !== null && existingCv.schemaVersion >= CURRENT_EXTRACTION_VERSION;

    let candidate = existing;
    let cv = existingCv;
    let merged = false;

    if (!reuse) {
      const recent = await prisma.candidate.count({
        where: { uploadedById: session.user.id, createdAt: { gte: new Date(Date.now() - 60_000) } },
      });
      if (recent >= MAX_NEW_CVS_PER_MINUTE) {
        return { ok: false, message: "Too many new CVs in the last minute. Wait a moment and try again." };
      }

      const extracted = await extractCv(buffer);
      const embedding = await safeEmbedding(extracted);
      const data = {
        extracted: JSON.parse(JSON.stringify(extracted)),
        summary: extracted.summary,
        ...(embedding ? { embedding } : {}),
      };
      const fileName = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 120) || "cv.pdf";

      if (existing) {
        candidate = await prisma.candidate.update({ where: { id: existing.id }, data });
      } else {
        const sameEmail = await findCandidateByEmail(extracted.contact.email);
        if (sameEmail) {
          // Same person sent a new CV: update their record, keep every match, stage and history.
          merged = true;
          candidate = await prisma.candidate.update({
            where: { id: sameEmail.id },
            data: { ...data, fileHash, fileName },
          });
        } else {
          candidate = await prisma.candidate.create({
            data: { ...data, fileHash, fileName, uploadedById: session.user.id },
          });
        }
      }
      cv = extracted;
      await audit({
        action: AuditAction.CV_ANALYZED,
        actorId: session.user.id,
        entityType: "Candidate",
        entityId: candidate.id,
        ...(merged ? { metadata: { mergedByEmail: true } } : {}),
      });
    }
    if (!candidate || !cv) throw new Error("Candidate record missing after analysis");

    if (merged) {
      await prisma.candidateFile.upsert({
        where: { candidateId: candidate.id },
        create: { candidateId: candidate.id, data: new Uint8Array(buffer), sizeBytes: buffer.length },
        update: { data: new Uint8Array(buffer), sizeBytes: buffer.length },
      });
    } else {
      const stored = await prisma.candidateFile.findUnique({ where: { candidateId: candidate.id }, select: { candidateId: true } });
      if (!stored) {
        await prisma.candidateFile.create({
          data: { candidateId: candidate.id, data: new Uint8Array(buffer), sizeBytes: buffer.length },
        });
      }
    }

    const matches = await matchCandidateToJobs(candidate.id, cv);
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: { fileName: candidate.fileName, cached: reuse, mergedWithExisting: merged, matches } };
  } catch (err) {
    return failure(err);
  }
}
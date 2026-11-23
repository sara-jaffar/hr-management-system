"use server";

import { z } from "zod";
import { AuditAction } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { audit } from "@/lib/audit";
import { CURRENT_EXTRACTION_VERSION, parseExtractedCv } from "@/lib/cv-schema";
import { candidateText, embedText } from "@/lib/embeddings";
import { rankCandidates, type SearchCandidate, type SearchFilters } from "@/lib/candidate-search";
import { prisma } from "@/lib/prisma";
import { notHired } from "@/lib/recruitment-scope";

type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };
const PAGE_SIZE = 10;
const REINDEX_BATCH = 25;
const ACTIVE_STAGES = ["SUGGESTED", "SHORTLISTED", "INTERVIEWING", "OFFERED"] as const;
const STAGE_PRIORITY: Record<string, number> = {
  OFFERED: 0,
  INTERVIEWING: 1,
  SHORTLISTED: 2,
  SUGGESTED: 3,
  HIRED: 4,
  REJECTED: 5,
  WITHDRAWN: 6,
};

const searchSchema = z.object({
  query: z.string().trim().min(3).max(300),
  minYears: z.coerce.number().int().min(0).max(60).default(0),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  stage: z
    .enum(["SUGGESTED", "SHORTLISTED", "INTERVIEWING", "OFFERED", "HIRED", "REJECTED", "WITHDRAWN"])
    .nullable()
    .default(null),
  includeClosed: z.boolean().default(false),
  page: z.coerce.number().int().min(1).max(100).default(1),
});

export type SearchJob = { matchId: string; jobId: string; jobTitle: string; stage: string };

// One hit per candidate. `jobs` lists every job the person is matched to (empty for the talent pool).
export type SearchHit = {
  id: string; // candidate id
  candidateId: string;
  fileName: string;
  name: string;
  headline: string | null;
  summary: string;
  topSkills: string[];
  years: number;
  similarity: number;
  semantic: number;
  skillsTotal: number;
  matchedSkills: string[];
  reason: string;
  staleEmbedding: boolean;
  jobs: SearchJob[];
};
export type SearchPage = { hits: SearchHit[]; total: number; page: number; pageSize: number; hasMore: boolean };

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
  console.error("[candidate-search]", err);
  return { ok: false, message: "Something went wrong. Please try again." };
}

export async function searchCandidates(input: unknown): Promise<ActionResult<SearchPage>> {
  try {
    const session = await requirePermission("recruitment:view");
    const parsed = searchSchema.safeParse(typeof input === "string" ? { query: input } : input);
    if (!parsed.success) return { ok: false, message: "Check the search text and filters." };
    const { query, page, includeClosed, ...filterInput } = parsed.data;
    const filters: SearchFilters = filterInput;

    const vector = await embedText(query, "RETRIEVAL_QUERY");
    if (!vector) return { ok: false, message: "Search is unavailable right now." };

    // Which job matches count as visible:
    //  - a stage was chosen: only that stage
    //  - "include closed" ticked: every stage
    //  - default: active stages only (hired, rejected and withdrawn are hidden)
    const visibleJob: Prisma.JobMatchWhereInput = { job: { status: { in: ["OPEN", "CLOSED"] } } };
    const stageWhere: Prisma.JobMatchWhereInput = filters.stage
      ? { stage: filters.stage }
      : includeClosed
        ? {}
        : { stage: { in: [...ACTIVE_STAGES] } };
    const matchWhere: Prisma.JobMatchWhereInput = { AND: [visibleJob, stageWhere] };

    // Candidates with no job match at all (uploaded while nothing was open) stay searchable by default.
    const stageScope: Prisma.CandidateWhereInput = filters.stage
      ? { matches: { some: matchWhere } }
      : includeClosed
        ? {}
        : { OR: [{ matches: { none: visibleJob } }, { matches: { some: matchWhere } }] };

    // Hired people (and former employees) are never search results.
    const candidateWhere: Prisma.CandidateWhereInput = { AND: [notHired, stageScope] };

    const candidates = await prisma.candidate.findMany({
      where: candidateWhere,
      select: {
        id: true,
        fileName: true,
        summary: true,
        embedding: true,
        extracted: true,
        matches: {
          where: matchWhere,
          select: { id: true, stage: true, job: { select: { id: true, title: true } } },
        },
      },
    });
    const searchCandidates: SearchCandidate[] = candidates.map((candidate) => ({
      id: candidate.id,
      fileName: candidate.fileName,
      summary: candidate.summary,
      embedding: Array.isArray(candidate.embedding) ? candidate.embedding.filter((value): value is number => typeof value === "number") : null,
      profile: parseExtractedCv(candidate.extracted),
      matches: candidate.matches.map((match) => ({
        id: match.id,
        jobId: match.job.id,
        jobTitle: match.job.title,
        stage: match.stage,
      })),
    }));

    const ranked = rankCandidates(query, vector, searchCandidates, filters);
    const allHits = ranked.map((candidate): SearchHit => ({
      id: candidate.id,
      candidateId: candidate.id,
      fileName: candidate.fileName,
      name: candidate.profile.contact.name ?? candidate.fileName,
      headline: candidate.profile.headline,
      summary: candidate.summary,
      topSkills: candidate.profile.skills.slice(0, 5).map((skill) => skill.name),
      years: candidate.profile.totalExperienceYears,
      similarity: candidate.similarity,
      semantic: candidate.semantic,
      skillsTotal: candidate.skillsTotal,
      matchedSkills: candidate.matchedSkills,
      reason: candidate.reason,
      staleEmbedding: candidate.staleEmbedding,
      jobs: [...candidate.matches]
        .sort(
          (a, b) =>
            (STAGE_PRIORITY[a.stage] ?? 9) - (STAGE_PRIORITY[b.stage] ?? 9) || a.jobTitle.localeCompare(b.jobTitle),
        )
        .map((match) => ({ matchId: match.id, jobId: match.jobId, jobTitle: match.jobTitle, stage: match.stage })),
    }));

    await audit({
      action: AuditAction.SEARCH_PERFORMED,
      actorId: session.user.id,
      entityType: "CandidateSearch",
      metadata: { query: query.slice(0, 200), resultCount: allHits.length },
    });
    const start = (page - 1) * PAGE_SIZE;
    return {
      ok: true,
      data: { hits: allHits.slice(start, start + PAGE_SIZE), total: allHits.length, page, pageSize: PAGE_SIZE, hasMore: start + PAGE_SIZE < allHits.length },
    };
  } catch (err) {
    return failure(err);
  }
}

// Candidates uploaded before embeddings existed. Uses the saved extraction, so it does not
// re-read any PDF. Up to 25 per press, to respect the free tier.
export async function backfillEmbeddings(): Promise<ActionResult<{ indexed: number; total: number; remaining: number }>> {
  try {
    await requirePermission("recruitment:manage");
    const rows = await prisma.candidate.findMany({ select: { id: true, extracted: true, embedding: true } });
    const needsIndex = rows.filter((row) => {
      const profile = parseExtractedCv(row.extracted);
      return !Array.isArray(row.embedding) || profile.schemaVersion < CURRENT_EXTRACTION_VERSION;
    });
    const indexedBefore = rows.length - needsIndex.length;

    let done = 0;
    for (const row of needsIndex.slice(0, 25)) {
      try {
        const vector = await embedText(candidateText(parseExtractedCv(row.extracted)), "RETRIEVAL_DOCUMENT");
        if (!vector) continue;
        await prisma.candidate.update({ where: { id: row.id }, data: { embedding: vector } });
        done++;
      } catch (err) {
        console.error("[backfill]", err);
        break; // most likely a rate limit, stop and let the user try again in a minute
      }
    }
    return { ok: true, data: { indexed: indexedBefore + done, total: rows.length, remaining: needsIndex.length - done } };
  } catch (err) {
    return failure(err);
  }
}

// Re-embeds EVERY candidate (needed once, because old embeddings were made without a task type).
// Works in batches by offset. `next` is null when finished, and `stopped` is true if it hit an error
// (likely a rate limit), in which case call again with the same `next` to resume.
export async function reindexAllEmbeddings(
  offset = 0,
): Promise<ActionResult<{ processed: number; next: number | null; total: number; stopped: boolean }>> {
  try {
    await requirePermission("recruitment:manage");
    const safeOffset = Number.isInteger(offset) && offset > 0 ? offset : 0;
    const total = await prisma.candidate.count();
    const rows = await prisma.candidate.findMany({
      select: { id: true, extracted: true },
      orderBy: { id: "asc" },
      skip: safeOffset,
      take: REINDEX_BATCH,
    });

    let done = 0;
    let stopped = false;
    for (const row of rows) {
      try {
        const vector = await embedText(candidateText(parseExtractedCv(row.extracted)), "RETRIEVAL_DOCUMENT");
        if (vector) await prisma.candidate.update({ where: { id: row.id }, data: { embedding: vector } });
        done++;
      } catch (err) {
        console.error("[reindex]", err);
        stopped = true;
        break;
      }
    }
    const next = safeOffset + done;
    return { ok: true, data: { processed: next, next: !stopped && next >= total ? null : next, total, stopped } };
  } catch (err) {
    return failure(err);
  }
}
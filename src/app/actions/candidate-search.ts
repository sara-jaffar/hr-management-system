"use server";

import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { parseExtractedCv } from "@/lib/cv-schema";
import { candidateText, cosine, embedText } from "@/lib/embeddings";
import { prisma } from "@/lib/prisma";

type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };
export type SearchHit = { id: string; fileName: string; summary: string; similarity: number };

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

export async function searchCandidates(query: string): Promise<ActionResult<SearchHit[]>> {
  try {
    await requirePermission("recruitment:view");
    const text = String(query ?? "").trim().slice(0, 300);
    if (text.length < 3) return { ok: false, message: "Describe who you are looking for." };

    const vector = await embedText(text);
    if (!vector) return { ok: false, message: "Search is unavailable right now." };

    const candidates = await prisma.candidate.findMany({
      select: { id: true, fileName: true, summary: true, embedding: true },
    });
    const hits = candidates
      .filter((c) => Array.isArray(c.embedding))
      .map((c) => ({
        id: c.id,
        fileName: c.fileName,
        summary: c.summary,
        similarity: Math.round(cosine(vector, c.embedding as number[]) * 100),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 10);
    return { ok: true, data: hits };
  } catch (err) {
    return failure(err);
  }
}

// Candidates uploaded before embeddings existed. Uses the saved extraction, so it does not
// re-read any PDF. Up to 25 per press, to respect the free tier.
export async function backfillEmbeddings(): Promise<ActionResult<{ done: number; remaining: number }>> {
  try {
    await requirePermission("recruitment:manage");
    const rows = await prisma.candidate.findMany({ select: { id: true, extracted: true, embedding: true } });
    const missing = rows.filter((r) => !Array.isArray(r.embedding));

    let done = 0;
    for (const row of missing.slice(0, 25)) {
      try {
        const vector = await embedText(candidateText(parseExtractedCv(row.extracted)));
        if (!vector) continue;
        await prisma.candidate.update({ where: { id: row.id }, data: { embedding: vector } });
        done++;
      } catch (err) {
        console.error("[backfill]", err);
        break; // most likely a rate limit, stop and let the user try again in a minute
      }
    }
    return { ok: true, data: { done, remaining: missing.length - done } };
  } catch (err) {
    return failure(err);
  }
}
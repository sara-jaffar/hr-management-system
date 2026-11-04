import "server-only";
import type { ApplicationStage } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { StageError, canMove } from "@/lib/recruitment-stages";

// The transaction client, so this can run inside a larger transaction
// (for example "mark as hired" + "create invitation").
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// This is the ONLY function that writes JobMatch.stage. Every action goes through it,
// so the pipeline and its history can never drift apart.
export async function moveStage(
  tx: Tx,
  matchId: string,
  to: ApplicationStage,
  actorId: string,
  note?: string,
): Promise<void> {
  const match = await tx.jobMatch.findUnique({ where: { id: matchId }, select: { stage: true } });
  if (!match) throw new StageError("Candidate not found for this job.");
  if (!canMove(match.stage, to)) {
    throw new StageError(`Cannot move a candidate from ${match.stage} to ${to}.`);
  }

  // The `stage: match.stage` condition makes two people changing the same candidate
  // at the same time safe: the second one updates 0 rows and gets a clear error.
  const { count } = await tx.jobMatch.updateMany({
    where: { id: matchId, stage: match.stage },
    data: { stage: to, stageUpdatedAt: new Date() },
  });
  if (count !== 1) {
    throw new StageError("This candidate was just updated by someone else. Refresh and try again.");
  }

  // Leaving the interview track means the manager's proposed times are no longer relevant.
  if (to === "SUGGESTED" || to === "REJECTED" || to === "WITHDRAWN") {
    await tx.interviewSlot.updateMany({
      where: { matchId, status: "PROPOSED" },
      data: { status: "DISCARDED" },
    });
  }
  // Un-shortlisting resets the manager's review, so a later shortlist starts fresh.
  if (to === "SUGGESTED") {
    await tx.jobMatch.update({
      where: { id: matchId },
      data: {
        managerDecision: null,
        managerNote: null,
        managerDecidedAt: null,
        managerDecidedById: null,
        scheduleNote: null,
      },
    });
  }

  await tx.applicationEvent.create({
    data: { matchId, fromStage: match.stage, toStage: to, byUserId: actorId, note: note ?? null },
  });
}
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { failure, UserFacingError, type ActionResult } from "@/lib/recruitment-failure";
import { interviewerBusy } from "@/lib/recruitment-schedule";

const MAX_AHEAD_DAYS = 60;
const matchId = z.string().min(1).max(40);

const reviewSchema = z.discriminatedUnion("decision", [
  z.object({
    matchId,
    decision: z.literal("INTERESTED"),
    slots: z.array(z.string().datetime()).min(1, "Propose at least one time.").max(3, "Propose up to three times."),
    durationMin: z.coerce.number().int().min(15).max(480),
    mode: z.enum(["ONSITE", "VIDEO", "PHONE"]),
    locationOrLink: z.string().trim().max(300).optional(),
  }),
  z.object({
    matchId,
    decision: z.literal("DECLINED"),
    note: z.string().trim().min(3, "Give a short reason.").max(500),
  }),
]);

// The department manager answers for a shortlisted candidate: pass, or interview with 1-3 proposed times.
// Calling it again replaces the previous answer, as long as HR has not scheduled the interview yet.
export async function submitReview(input: unknown): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:review");
    const parsed = reviewSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check your answer." };
    const d = parsed.data;

    let starts: Date[] = [];
    if (d.decision === "INTERESTED") {
      if (d.mode !== "PHONE" && !d.locationOrLink) {
        return { ok: false, message: d.mode === "VIDEO" ? "Add the meeting link." : "Add the location." };
      }

      starts = d.slots.map((s) => new Date(s)).sort((a, b) => a.getTime() - b.getTime());
      const now = Date.now();
      for (const s of starts) {
        if (s.getTime() < now + 30 * 60_000) return { ok: false, message: "Proposed times must be at least 30 minutes from now." };
        if (s.getTime() > now + MAX_AHEAD_DAYS * 86_400_000) {
          return { ok: false, message: `Proposed times must be within the next ${MAX_AHEAD_DAYS} days.` };
        }
      }
      for (let i = 1; i < starts.length; i++) {
        if (starts[i].getTime() - starts[i - 1].getTime() < d.durationMin * 60_000) {
          return { ok: false, message: "Proposed times must not overlap each other." };
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      // Scope check: only the manager of the job's department can answer.
      const match = await tx.jobMatch.findFirst({
        where: {
          id: d.matchId,
          job: { department: { deletedAt: null, manager: { userId: session.user.id, deletedAt: null } } },
        },
        select: { stage: true },
      });
      if (!match) throw new UserFacingError("Candidate not found in your department.");
      if (match.stage !== "SHORTLISTED") {
        throw new UserFacingError("This candidate is no longer waiting for your review.");
      }

      // A new answer replaces any earlier proposal.
      await tx.interviewSlot.updateMany({
        where: { matchId: d.matchId, status: "PROPOSED" },
        data: { status: "DISCARDED" },
      });

      const now = new Date();
      if (d.decision === "DECLINED") {
        await tx.jobMatch.update({
          where: { id: d.matchId },
          data: {
            managerDecision: "DECLINED",
            managerNote: d.note,
            managerDecidedAt: now,
            managerDecidedById: session.user.id,
            scheduleNote: null,
          },
        });
        return;
      }

      for (const start of starts) {
        if (await interviewerBusy(tx, session.user.id, start, d.durationMin)) {
          throw new UserFacingError("You already have an interview that overlaps one of these times.");
        }
      }

      await tx.interviewSlot.createMany({
        data: starts.map((startsAt) => ({
          matchId: d.matchId,
          proposedById: session.user.id,
          startsAt,
          durationMin: d.durationMin,
          mode: d.mode,
          locationOrLink: d.locationOrLink || null,
        })),
      });
      await tx.jobMatch.update({
        where: { id: d.matchId },
        data: {
          managerDecision: "INTERESTED",
          managerNote: null,
          managerDecidedAt: now,
          managerDecidedById: session.user.id,
          scheduleNote: null,
        },
      });
    });

    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function respondToOffer(matchId: string, decision: "ACCEPTED" | "DECLINED", note?: string): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:review");
    const cleanNote = note?.trim().slice(0, 500) || null;
    if (decision === "DECLINED" && !cleanNote) return { ok: false, message: "Give a reason for declining the offer." };

    await prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.findFirst({
        where: {
          id: matchId,
          stage: "OFFERED",
          job: { department: { deletedAt: null, manager: { userId: session.user.id, deletedAt: null } } },
        },
        select: { id: true, offerDecision: true },
      });
      if (!match) throw new UserFacingError("This offer is no longer waiting for your response.");
      if (match.offerDecision) throw new UserFacingError("This offer already has a response.");
      await tx.jobMatch.update({
        where: { id: match.id },
        data: {
          offerDecision: decision,
          offerNote: cleanNote,
          offerDecidedAt: new Date(),
          offerDecidedById: session.user.id,
        },
      });
    });
    revalidatePath("/recruitment", "layout");
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}
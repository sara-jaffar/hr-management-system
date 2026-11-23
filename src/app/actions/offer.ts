"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth-authorization";
import { deliverEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { failure, UserFacingError, type ActionResult } from "@/lib/recruitment-failure";
import { offerDraft } from "@/lib/recruitment-emails";
import { moveStage } from "@/lib/recruitment-workflow";

const offerSchema = z.object({
  matchId: z.string().min(1).max(40),
  name: z.string().trim().min(2, "Enter the candidate's name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(320),
});

export type OfferOutcome = { provider: string };

function refresh() {
  revalidatePath("/recruitment", "layout");
  revalidatePath("/");
}

// INTERVIEWING -> OFFERED. Needs finished interview feedback, so nobody gets an offer on a hunch.
// The offer email is logged to the console in development.
export async function makeOffer(input: unknown): Promise<ActionResult<OfferOutcome>> {
  try {
    const actor = await requirePermission("recruitment:manage");
    const parsed = offerSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the offer details." };
    const d = parsed.data;

    const match = await prisma.jobMatch.findUnique({
      where: { id: d.matchId },
      select: {
        stage: true,
        job: { select: { title: true, position: { select: { title: true } } } },
        interviews: { select: { status: true } },
      },
    });
    if (!match) throw new UserFacingError("Candidate not found for this job.");
    if (match.stage !== "INTERVIEWING") {
      throw new UserFacingError("An offer can only be made to a candidate in the interview stage.");
    }
    if (match.interviews.some((i) => i.status === "SCHEDULED")) {
      throw new UserFacingError("An interview is still waiting for feedback.");
    }
    if (!match.interviews.some((i) => i.status === "COMPLETED")) {
      throw new UserFacingError("Complete at least one interview before making an offer.");
    }

    const jobTitle = match.job.position?.title ?? match.job.title;
    const draft = offerDraft({ name: d.name, jobTitle });
    const sent = await deliverEmail({ to: d.email, subject: draft.subject, text: draft.body });
    if (!sent.ok) {
      return {
        ok: false,
        message: `The offer email could not be sent (${sent.error}). The candidate was not moved to Offered.`,
      };
    }

    await prisma.$transaction((tx) =>
      moveStage(tx, d.matchId, "OFFERED", actor.user.id, `Offer made. Offer email sent to ${d.email}.`),
    );

    refresh();
    return { ok: true, data: { provider: sent.provider } };
  } catch (err) {
    return failure(err);
  }
}

// OFFERED -> INTERVIEWING. HR takes the offer back. The interview feedback is kept,
// so the candidate can be offered again straight away.
export async function cancelOffer(matchId: string, note?: string): Promise<ActionResult<null>> {
  try {
    const actor = await requirePermission("recruitment:manage");
    const cleanNote = note?.trim().slice(0, 500) || "Offer cancelled by HR";

    await prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.findUnique({ where: { id: matchId }, select: { stage: true } });
      if (!match) throw new UserFacingError("Candidate not found for this job.");
      if (match.stage !== "OFFERED") throw new UserFacingError("There is no open offer to cancel.");
      await moveStage(tx, matchId, "INTERVIEWING", actor.user.id, cleanNote);
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// REJECTED or WITHDRAWN -> SHORTLISTED. Starts the process again for this candidate.
// The manager's old review is cleared so they decide again.
export async function reopenApplication(matchId: string): Promise<ActionResult<null>> {
  try {
    const actor = await requirePermission("recruitment:manage");

    await prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.findUnique({
        where: { id: matchId },
        select: { stage: true, job: { select: { status: true } } },
      });
      if (!match) throw new UserFacingError("Candidate not found for this job.");
      if (match.stage !== "REJECTED" && match.stage !== "WITHDRAWN") {
        throw new UserFacingError("Only a rejected or declined application can be reopened.");
      }
      if (match.job.status !== "OPEN") throw new UserFacingError("Reopen the job before reopening this candidate.");

      await moveStage(tx, matchId, "SHORTLISTED", actor.user.id, "Application reopened by HR");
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
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}
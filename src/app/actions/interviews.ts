"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { failure, UserFacingError, type ActionResult } from "@/lib/recruitment-failure";
import { interviewerBusy } from "@/lib/recruitment-schedule";
import { moveStage } from "@/lib/recruitment-workflow";

const refresh = () => revalidatePath("/recruitment", "layout");

const scheduleSchema = z.object({
  matchId: z.string().min(1).max(40),
  interviewerId: z.string().min(1).max(64),
  scheduledAt: z.string().datetime(), // ISO string made in the browser, so the time zone is never guessed
  durationMin: z.coerce.number().int().min(15).max(480),
  mode: z.enum(["ONSITE", "VIDEO", "PHONE"]),
  locationOrLink: z.string().trim().max(300).optional(),
});

// HR schedules directly, without the manager's proposed times (used when a job has no
// department manager, or for a second round).
export async function scheduleInterview(input: unknown): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const parsed = scheduleSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Check the interview details." };
    const d = parsed.data;

    const start = new Date(d.scheduledAt);
    if (start.getTime() < Date.now() - 5 * 60_000) return { ok: false, message: "Choose a time in the future." };
    if (d.mode !== "PHONE" && !d.locationOrLink) {
      return { ok: false, message: d.mode === "VIDEO" ? "Add the meeting link." : "Add the location." };
    }

    await prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.findUnique({ where: { id: d.matchId }, select: { stage: true } });
      if (!match) throw new UserFacingError("Candidate not found for this job.");
      if (match.stage !== "SHORTLISTED" && match.stage !== "INTERVIEWING") {
        throw new UserFacingError("Only shortlisted candidates can be scheduled for an interview.");
      }
      const hiredMatch = await tx.jobMatch.findFirst({
        where: { id: { not: d.matchId }, candidate: { matches: { some: { stage: "HIRED" } } } },
        select: { id: true },
      });
      if (hiredMatch) {
        throw new UserFacingError("This candidate has already been hired and cannot be scheduled for another interview.");
      }

      const interviewer = await tx.user.findFirst({
        where: { id: d.interviewerId, status: "ACTIVE", role: { in: ["MANAGER", "HR_ADMIN"] } },
        select: { id: true },
      });
      if (!interviewer) throw new UserFacingError("Choose an active manager or HR user as the interviewer.");

      if (await interviewerBusy(tx, interviewer.id, start, d.durationMin)) {
        throw new UserFacingError("That interviewer already has an interview at this time.");
      }

      await tx.interview.create({
        data: {
          matchId: d.matchId,
          interviewerId: interviewer.id,
          scheduledAt: start,
          durationMin: d.durationMin,
          mode: d.mode,
          locationOrLink: d.locationOrLink || null,
          createdById: session.user.id,
        },
      });
      // Anything the manager proposed earlier is replaced by this booking.
      await tx.interviewSlot.updateMany({
        where: { matchId: d.matchId, status: "PROPOSED" },
        data: { status: "DISCARDED" },
      });

      if (match.stage === "SHORTLISTED") {
        await moveStage(tx, d.matchId, "INTERVIEWING", session.user.id, "Interview scheduled");
      }
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// HR called the candidate and they accepted one of the manager's proposed times.
export async function confirmSlot(slotId: string): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:manage");

    await prisma.$transaction(async (tx) => {
      const slot = await tx.interviewSlot.findUnique({
        where: { id: slotId },
        select: {
          id: true,
          matchId: true,
          proposedById: true,
          startsAt: true,
          durationMin: true,
          mode: true,
          locationOrLink: true,
          status: true,
          match: { select: { stage: true, candidateId: true } },
        },
      });
      if (!slot || slot.status !== "PROPOSED") throw new UserFacingError("This time is no longer available. Refresh the page.");
      if (slot.match.stage !== "SHORTLISTED") throw new UserFacingError("This candidate is no longer waiting to be scheduled.");
      const hiredMatch = await tx.jobMatch.findFirst({
        where: { candidateId: slot.match.candidateId, id: { not: slot.matchId }, stage: "HIRED" },
        select: { id: true },
      });
      if (hiredMatch) throw new UserFacingError("This candidate has already been hired and cannot be scheduled for another interview.");
      if (slot.startsAt.getTime() < Date.now()) {
        throw new UserFacingError("This time has already passed. Ask the manager for new times.");
      }

      const interviewer = await tx.user.findFirst({
        where: { id: slot.proposedById, status: "ACTIVE", role: { in: ["MANAGER", "HR_ADMIN"] } },
        select: { id: true },
      });
      if (!interviewer) throw new UserFacingError("The manager who proposed this time is no longer active.");

      // Another candidate may have been booked into the same slot since it was proposed.
      if (await interviewerBusy(tx, interviewer.id, slot.startsAt, slot.durationMin)) {
        throw new UserFacingError("The manager now has another interview at this time. Pick another time or ask for new ones.");
      }

      const claimed = await tx.interviewSlot.updateMany({
        where: { id: slot.id, status: "PROPOSED" },
        data: { status: "SELECTED" },
      });
      if (claimed.count !== 1) throw new UserFacingError("This time was just taken. Refresh the page.");

      await tx.interviewSlot.updateMany({
        where: { matchId: slot.matchId, status: "PROPOSED" },
        data: { status: "DISCARDED" },
      });
      await tx.interview.create({
        data: {
          matchId: slot.matchId,
          interviewerId: interviewer.id,
          scheduledAt: slot.startsAt,
          durationMin: slot.durationMin,
          mode: slot.mode,
          locationOrLink: slot.locationOrLink,
          createdById: session.user.id,
        },
      });
      await tx.jobMatch.update({ where: { id: slot.matchId }, data: { scheduleNote: null } });
      await moveStage(tx, slot.matchId, "INTERVIEWING", session.user.id, "Interview confirmed from the manager's proposed times");
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// None of the proposed times worked for the candidate: ask the manager for new ones.
export async function requestNewTimes(matchId: string, note: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    const clean = note.trim().slice(0, 500);
    if (clean.length < 3) return { ok: false, message: "Tell the manager what is needed, for example the candidate's availability." };

    await prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.findUnique({
        where: { id: matchId },
        select: { stage: true, managerDecision: true },
      });
      if (!match || match.stage !== "SHORTLISTED" || match.managerDecision !== "INTERESTED") {
        throw new UserFacingError("There is nothing to reschedule for this candidate.");
      }
      await tx.interviewSlot.updateMany({
        where: { matchId, status: "PROPOSED" },
        data: { status: "DISCARDED" },
      });
      await tx.jobMatch.update({ where: { id: matchId }, data: { scheduleNote: clean } });
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function cancelInterview(interviewId: string, reason: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    const clean = reason.trim().slice(0, 500);
    if (clean.length < 2) return { ok: false, message: "Give a short reason." };

    const { count } = await prisma.interview.updateMany({
      where: { id: interviewId, status: "SCHEDULED" },
      data: { status: "CANCELLED", cancelReason: clean },
    });
    if (count !== 1) return { ok: false, message: "This interview can no longer be cancelled." };

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

export async function markNoShow(interviewId: string): Promise<ActionResult<null>> {
  try {
    await requirePermission("recruitment:manage");
    const { count } = await prisma.interview.updateMany({
      where: { id: interviewId, status: "SCHEDULED" },
      data: { status: "NO_SHOW" },
    });
    if (count !== 1) return { ok: false, message: "This interview is not scheduled any more." };

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

const feedbackSchema = z.object({
  interviewId: z.string().min(1).max(40),
  rating: z.coerce.number().int().min(1, "Choose a rating.").max(5),
  recommendation: z.enum(["STRONG_YES", "YES", "NO", "STRONG_NO"], { message: "Choose a recommendation." }),
  feedback: z.string().trim().min(10, "Write at least a couple of sentences.").max(2000),
});

// Only the assigned interviewer can submit, and only once.
export async function submitInterviewFeedback(input: unknown): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:interview");
    const parsed = feedbackSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check your feedback." };
    const d = parsed.data;

    const interview = await prisma.interview.findFirst({
      where: { id: d.interviewId, interviewerId: session.user.id, status: "SCHEDULED" },
      select: { scheduledAt: true },
    });
    if (!interview) return { ok: false, message: "This interview was not found or already has feedback." };
    if (interview.scheduledAt.getTime() > Date.now()) {
      return { ok: false, message: "You can submit feedback once the interview time has started." };
    }

    const { count } = await prisma.interview.updateMany({
      where: { id: d.interviewId, interviewerId: session.user.id, status: "SCHEDULED", scheduledAt: { lte: new Date() } },
      data: {
        status: "COMPLETED",
        rating: d.rating,
        recommendation: d.recommendation,
        feedback: d.feedback,
        completedAt: new Date(),
      },
    });
    if (count !== 1) return { ok: false, message: "This interview was not found or already has feedback." };

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}

// INTERVIEWING -> OFFERED. Needs finished feedback so nobody gets an offer on a hunch.
export async function makeOffer(matchId: string, note?: string): Promise<ActionResult<null>> {
  try {
    const session = await requirePermission("recruitment:manage");
    const cleanNote = note?.trim().slice(0, 500) || undefined;

    await prisma.$transaction(async (tx) => {
      const match = await tx.jobMatch.findUnique({
        where: { id: matchId },
        select: { stage: true, offerDecision: true },
      });
      if (!match || match.stage !== "INTERVIEWING") throw new UserFacingError("This candidate is not ready for an offer.");
      if (match.offerDecision === "DECLINED") throw new UserFacingError("This offer was declined by the manager.");
      const interviews = await tx.interview.findMany({ where: { matchId }, select: { status: true } });
      if (interviews.some((i) => i.status === "SCHEDULED")) {
        throw new UserFacingError("An interview is still waiting for feedback.");
      }
      if (!interviews.some((i) => i.status === "COMPLETED")) {
        throw new UserFacingError("Complete at least one interview before making an offer.");
      }
      await tx.jobMatch.update({
        where: { id: matchId },
        data: { offerDecision: null, offerNote: cleanNote ?? null, offerDecidedAt: null, offerDecidedById: null },
      });
      await moveStage(tx, matchId, "OFFERED", session.user.id, cleanNote);
    });

    refresh();
    return { ok: true, data: null };
  } catch (err) {
    return failure(err);
  }
}
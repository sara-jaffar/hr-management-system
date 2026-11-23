"use server";

import { requireSession } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { notHired } from "@/lib/recruitment-scope";

export type RecruitmentInboxCounts = {
  candidates: number;
  interviews: number;
  /** HR: interview finished, an offer decision is due. */
  offers: number;
  /** HR: offer sent, waiting for the candidate's answer (hire or mark declined). */
  pendingOffers: number;
};

export async function getRecruitmentInboxCounts(): Promise<RecruitmentInboxCounts> {
  const session = await requireSession();
  const isHr = session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN";

  const [candidates, interviews, offers, pendingOffers] = await Promise.all([
    prisma.jobMatch.count({
      where: isHr
        ? {
            stage: "SHORTLISTED",
            candidate: notHired,
            managerDecision: "INTERESTED",
            slots: { some: { status: "PROPOSED" } },
            job: { status: { in: ["OPEN", "CLOSED"] } },
          }
        : {
            stage: "SHORTLISTED",
            candidate: notHired,
            job: {
              status: { in: ["OPEN", "CLOSED"] },
              department: { deletedAt: null, manager: { userId: session.user.id, deletedAt: null } },
            },
            OR: [
              { managerDecision: null },
              {
                managerDecision: "INTERESTED",
                scheduleNote: { not: null },
                slots: { none: { status: "PROPOSED" } },
              },
            ],
          },
    }),
    prisma.interview.count({
      where: {
        interviewerId: session.user.id,
        status: "SCHEDULED",
        scheduledAt: { lte: new Date() },
      },
    }),
    isHr
      ? prisma.jobMatch.count({
          where: {
            stage: "INTERVIEWING",
            candidate: notHired,
            job: { status: { in: ["OPEN", "CLOSED"] } },
            interviews: {
              some: { status: "COMPLETED" },
              none: { status: "SCHEDULED" },
            },
          },
        })
      : Promise.resolve(0),
    isHr
      ? prisma.jobMatch.count({
          where: {
            stage: "OFFERED",
            job: { status: { in: ["OPEN", "CLOSED"] } },
          },
        })
      : Promise.resolve(0),
  ]);

  return { candidates, interviews, offers, pendingOffers };
}
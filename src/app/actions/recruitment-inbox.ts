"use server";

import { requireSession } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export type RecruitmentInboxCounts = {
  candidates: number;
  interviews: number;
};

export async function getRecruitmentInboxCounts(): Promise<RecruitmentInboxCounts> {
  const session = await requireSession();
  const isHr = session.user.role === "HR_ADMIN" || session.user.role === "SUPER_ADMIN";

  const [candidates, interviews] = await Promise.all([
    prisma.jobMatch.count({
      where: isHr
        ? {
            stage: "SHORTLISTED",
            managerDecision: "INTERESTED",
            slots: { some: { status: "PROPOSED" } },
            job: { status: { in: ["OPEN", "CLOSED"] } },
          }
        : {
            stage: "SHORTLISTED",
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
  ]);

  return { candidates, interviews };
}

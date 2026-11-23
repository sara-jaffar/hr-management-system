import type { Prisma } from "@/generated/prisma/client";

// One place that decides who counts as a candidate and whose task something is.

// Candidates who were never hired. Anyone with a HIRED application is an employee
// (or a former employee), so they stay out of search and out of other jobs.
export const notHired: Prisma.CandidateWhereInput = {
  matches: { none: { stage: "HIRED" } },
};

// An application is visible when it is the one that led to the hire,
// or when its candidate was never hired for anything.
export const visibleMatch: Prisma.JobMatchWhereInput = {
  OR: [{ stage: "HIRED" }, { candidate: notHired }],
};

// Interviews that have started and still need feedback from THIS person.
export function feedbackDueFor(userId: string, now: Date): Prisma.InterviewWhereInput {
  return { interviewerId: userId, status: "SCHEDULED", scheduledAt: { lt: now } };
}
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

export type HireState = {
  stage: string;
  hiredUser: {
    status: string;
    employeeProfile: { deletedAt: Date | null; status: string } | null;
  } | null;
};

// A hire whose person has left: the account is disabled, the employee is terminated,
// or the account no longer exists. The application stays HIRED for the record,
// but it no longer blocks cleanup.
export function isFormerHire(match: HireState): boolean {
  if (match.stage !== "HIRED") return false;
  const user = match.hiredUser;
  if (!user) return true;
  if (user.status === "DISABLED") return true;
  const employee = user.employeeProfile;
  return employee !== null && (employee.deletedAt !== null || employee.status === "TERMINATED");
}
import type { ApplicationStage } from "@/generated/prisma/enums";

// Pure rules, no database and no "server-only", so unit tests can import this file directly.

export const ALLOWED: Record<ApplicationStage, readonly ApplicationStage[]> = {
  SUGGESTED: ["SHORTLISTED", "REJECTED"],
  SHORTLISTED: ["SUGGESTED", "INTERVIEWING", "REJECTED"],
  INTERVIEWING: ["OFFERED", "REJECTED"],
  // INTERVIEWING: HR cancels the offer and can make it again.
  OFFERED: ["HIRED", "INTERVIEWING", "REJECTED", "WITHDRAWN"],
  HIRED: [],
  // SHORTLISTED: HR reopens a rejected or declined application.
  REJECTED: ["SHORTLISTED"],
  WITHDRAWN: ["SHORTLISTED"],
};

export class StageError extends Error {}

export function canMove(from: ApplicationStage, to: ApplicationStage): boolean {
  return ALLOWED[from].includes(to);
}

export function isTerminal(stage: ApplicationStage): boolean {
  return ALLOWED[stage].length === 0;
}
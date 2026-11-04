import type { ApplicationStage } from "@/generated/prisma/enums";

// Pure rules, no database and no "server-only", so unit tests can import this file directly.

export const ALLOWED: Record<ApplicationStage, readonly ApplicationStage[]> = {
  SUGGESTED: ["SHORTLISTED", "REJECTED"],
  SHORTLISTED: ["SUGGESTED", "INTERVIEWING", "REJECTED"],
  INTERVIEWING: ["OFFERED", "REJECTED"],
  OFFERED: ["HIRED", "REJECTED", "WITHDRAWN"],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export class StageError extends Error {}

export function canMove(from: ApplicationStage, to: ApplicationStage): boolean {
  return ALLOWED[from].includes(to);
}

export function isTerminal(stage: ApplicationStage): boolean {
  return ALLOWED[stage].length === 0;
}
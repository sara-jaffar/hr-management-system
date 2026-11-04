import type { ApplicationStage, JobStatus } from "@/generated/prisma/enums";

export const STAGE_LABEL: Record<ApplicationStage, string> = {
  SUGGESTED: "Suggested",
  SHORTLISTED: "Shortlisted",
  INTERVIEWING: "Interviewing",
  OFFERED: "Offered",
  HIRED: "Hired",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

// Reuses your existing status-pill colour classes.
export const STAGE_CLASS: Record<ApplicationStage, string> = {
  SUGGESTED: "",
  SHORTLISTED: "status-pending",
  INTERVIEWING: "status-pending",
  OFFERED: "status-approved",
  HIRED: "status-approved",
  REJECTED: "status-rejected",
  WITHDRAWN: "status-rejected",
};

export const STAGE_ORDER: ApplicationStage[] = [
  "SUGGESTED",
  "SHORTLISTED",
  "INTERVIEWING",
  "OFFERED",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
];

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  REQUESTED: "Awaiting approval",
  OPEN: "Open",
  CLOSED: "Closed",
  REJECTED: "Rejected",
};

export const JOB_STATUS_CLASS: Record<JobStatus, string> = {
  REQUESTED: "is-pending",
  OPEN: "is-open",
  CLOSED: "is-closed",
  REJECTED: "is-closed",
};
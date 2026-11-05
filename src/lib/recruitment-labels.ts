import type {
  ApplicationStage,
  InterviewMode,
  InterviewRecommendation,
  InterviewStatus,
  JobStatus,
} from "@/generated/prisma/enums";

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

export const MODE_LABEL: Record<InterviewMode, string> = {
  ONSITE: "On site",
  VIDEO: "Video call",
  PHONE: "Phone call",
};

export const INTERVIEW_STATUS_LABEL: Record<InterviewStatus, string> = {
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
};

export const INTERVIEW_STATUS_CLASS: Record<InterviewStatus, string> = {
  SCHEDULED: "status-pending",
  COMPLETED: "status-approved",
  CANCELLED: "status-rejected",
  NO_SHOW: "status-rejected",
};

export function interviewStatusLabel(status: InterviewStatus, scheduledAt: string | Date): string {
  if (status === "SCHEDULED" && new Date(scheduledAt).getTime() > Date.now()) return "Waiting for interview";
  return INTERVIEW_STATUS_LABEL[status];
}

export const RECOMMENDATION_LABEL: Record<InterviewRecommendation, string> = {
  STRONG_YES: "Strong yes",
  YES: "Yes",
  NO: "No",
  STRONG_NO: "Strong no",
};

export const RECOMMENDATION_OPTIONS: InterviewRecommendation[] = ["STRONG_YES", "YES", "NO", "STRONG_NO"];
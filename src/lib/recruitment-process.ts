import type { ApplicationStage, ManagerDecision } from "@/generated/prisma/enums";

export const PROCESS_STEPS = ["Shortlisted", "Manager review", "Pick a time", "Interview", "Offer", "Hired"] as const;
export const PROCESS_STEP_STATUS_CLASS = ["status-approved", "status-pending", "status-pending", "status-approved", "status-approved", "status-approved"] as const;
export type RecruitmentViewer = "hr" | "manager";

const HR_PROCESS_STEPS = ["Shortlisted", "Awaiting manager review", "Scheduling interview", "Interview scheduled", "Offer", "Hired"] as const;
const MANAGER_PROCESS_STEPS = PROCESS_STEPS;

export function processStepLabel(index: number, viewer: RecruitmentViewer): string {
  return (viewer === "hr" ? HR_PROCESS_STEPS : MANAGER_PROCESS_STEPS)[index] ?? "In progress";
}

export type ProcessState = { active: number; tone: "normal" | "declined"; done: boolean };

// Which step of the hiring process a candidate is on. Null means the stepper is not shown
// (not shortlisted yet, or the process ended in a rejection or withdrawal).
export function processState(
  stage: ApplicationStage,
  decision: ManagerDecision | null,
  hasManagerFlow = true,
): ProcessState | null {
  switch (stage) {
    case "SHORTLISTED":
      if (decision === "DECLINED") return { active: 1, tone: "declined", done: false };
      if (decision === "INTERESTED" || !hasManagerFlow) return { active: 2, tone: "normal", done: false };
      return { active: 1, tone: "normal", done: false };
    case "INTERVIEWING":
      return { active: 3, tone: "normal", done: false };
    case "OFFERED":
      return { active: 4, tone: "normal", done: false };
    case "HIRED":
      return { active: 5, tone: "normal", done: true };
    default:
      return null;
  }
}

export type ReviewState =
  | "NEEDS_DECISION"
  | "NEEDS_TIMES"
  | "WAITING_HR"
  | "INTERVIEW"
  | "READY_FOR_OFFER"
  | "OFFERED"
  | "HIRED"
  | "PASSED"
  | "CLOSED";

// The manager's view of one candidate.
export function reviewState(
  stage: ApplicationStage,
  decision: ManagerDecision | null,
  proposedSlotCount: number,
  interviewStatus?: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW",
): ReviewState | null {
  switch (stage) {
    case "SUGGESTED":
      return null;
    case "SHORTLISTED":
      if (decision === "DECLINED") return "PASSED";
      if (decision === "INTERESTED") return proposedSlotCount > 0 ? "WAITING_HR" : "NEEDS_TIMES";
      return "NEEDS_DECISION";
    case "INTERVIEWING":
      if (interviewStatus === "COMPLETED") return "READY_FOR_OFFER";
      return "INTERVIEW";
    case "OFFERED":
      return "OFFERED";
    case "HIRED":
      return "HIRED";
    default:
      return "CLOSED";
  }
}

export const REVIEW_STATE_LABEL: Record<ReviewState, string> = {
  NEEDS_DECISION: "Needs your decision",
  NEEDS_TIMES: "Propose new times",
  WAITING_HR: "Waiting for HR to confirm",
  INTERVIEW: "Interview scheduled",
  READY_FOR_OFFER: "Feedback complete · Ready for offer",
  OFFERED: "Offer made",
  HIRED: "Hired",
  PASSED: "You passed",
  CLOSED: "Closed",
};

export function reviewStateLabel(state: ReviewState, viewer: RecruitmentViewer): string {
  if (viewer === "manager") return REVIEW_STATE_LABEL[state];
  return {
    NEEDS_DECISION: "Awaiting manager decision",
    NEEDS_TIMES: "Manager requested new times",
    WAITING_HR: "Waiting for candidate confirmation",
    INTERVIEW: "Interview scheduled",
    READY_FOR_OFFER: "Feedback complete · Ready for offer",
    OFFERED: "Offer made",
    HIRED: "Hired",
    PASSED: "Manager passed",
    CLOSED: "Application closed",
  }[state];
}

export const REVIEW_STATE_CLASS: Record<ReviewState, string> = {
  NEEDS_DECISION: "status-pending",
  NEEDS_TIMES: "status-pending",
  WAITING_HR: "status-inactive",
  INTERVIEW: "status-approved",
  READY_FOR_OFFER: "status-approved",
  OFFERED: "status-approved",
  HIRED: "status-approved",
  PASSED: "status-rejected",
  CLOSED: "status-inactive",
};

export function needsAction(state: ReviewState): boolean {
  return state === "NEEDS_DECISION" || state === "NEEDS_TIMES";
}
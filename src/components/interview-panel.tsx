"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelInterview, makeOffer, markNoShow, scheduleInterview } from "@/app/actions/interviews";
import { ActionDialog } from "@/components/action-dialog";
import { EmailDraftBox } from "@/components/email-draft-box";
import { LocalDateTime } from "@/components/local-date-time";
import type { ApplicationStage } from "@/generated/prisma/enums";
import { interviewDraft } from "@/lib/recruitment-emails";
import type { ActionResult } from "@/lib/recruitment-failure";
import type { InterviewItem, InterviewerOption } from "@/lib/recruitment-interviews";
import {
  INTERVIEW_STATUS_CLASS,
  interviewStatusLabel,
  MODE_LABEL,
} from "@/lib/recruitment-labels";

type Props = {
  matchId: string;
  stage: ApplicationStage;
  candidateName: string;
  candidateEmail: string | null;
  jobTitle: string;
  interviews: InterviewItem[];
  interviewerOptions: InterviewerOption[];
  defaultInterviewerId: string | null;
};

export function InterviewPanel({
  matchId,
  stage,
  candidateName,
  candidateEmail,
  jobTitle,
  interviews,
  interviewerOptions,
  defaultInterviewerId,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [draftFor, setDraftFor] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [offerDialog, setOfferDialog] = useState(false);
  const [pending, startTransition] = useTransition();

  const canSchedule = stage === "SHORTLISTED" || stage === "INTERVIEWING";
  const canOffer = stage === "INTERVIEWING";
  const hasCompletedFeedback = interviews.some((interview) => interview.status === "COMPLETED" && interview.feedback);
  const hasPendingFeedback = interviews.some((interview) => interview.status === "SCHEDULED");

  function run(action: () => Promise<ActionResult<null>>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const when = new Date(String(data.get("when") ?? ""));
    if (Number.isNaN(when.getTime())) {
      setError("Choose a date and time.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await scheduleInterview({
        matchId,
        interviewerId: String(data.get("interviewerId") ?? ""),
        scheduledAt: when.toISOString(), // converted here, in the browser's own time zone
        durationMin: Number(data.get("durationMin")),
        mode: String(data.get("mode") ?? ""),
        locationOrLink: String(data.get("locationOrLink") ?? ""),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      form.reset();
      router.refresh();
    });
  }

  function renderDraft(i: InterviewItem) {
    const whenText = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(i.scheduledAt));
    const draft = interviewDraft({
      name: candidateName,
      jobTitle,
      whenText,
      durationMin: i.durationMin,
      mode: i.mode,
      locationOrLink: i.locationOrLink,
    });
    return <EmailDraftBox to={candidateEmail} subject={draft.subject} body={draft.body} />;
  }

  function cancel(i: InterviewItem, reason: string) {
    run(() => cancelInterview(i.id, reason));
    setCancelFor(null);
  }

  // Nothing to show before an interview exists, unless HR is expected to schedule it.
  if (interviews.length === 0 && !canSchedule) return null;

  return (
    <section className="panel ip-panel no-print" aria-labelledby="interviews-heading">
      <div className="ip-head">
        <h2 id="interviews-heading">Interviews</h2>
        {canOffer && hasCompletedFeedback && !hasPendingFeedback ? (
          <button
            className="primary-button"
            type="button"
            disabled={pending}
            onClick={() => setOfferDialog(true)}
          >
            {pending ? "Working..." : "Make offer"}
          </button>
        ) : null}
      </div>

      {interviews.length === 0 ? <p className="dialog-sub">No interview scheduled yet.</p> : null}
      {canOffer && !hasCompletedFeedback ? <p className="rv-banner is-warn">An interview with feedback is required before HR can make an offer.</p> : null}
      {canOffer && hasPendingFeedback ? <p className="rv-banner is-warn">Complete feedback for all scheduled interviews before making an offer.</p> : null}

      <ul className="ip-list">
        {interviews.map((i) => (
          <li className="ip-item" key={i.id}>
            <div className="ip-row">
              <strong><LocalDateTime iso={i.scheduledAt} /></strong>
              <span className={`status-pill ${INTERVIEW_STATUS_CLASS[i.status]}`}>{interviewStatusLabel(i.status, i.scheduledAt)}</span>
            </div>
            <p className="ip-meta">
              {MODE_LABEL[i.mode]} · {i.durationMin} min · with {i.interviewerName}
              {i.locationOrLink ? ` · ${i.locationOrLink}` : ""}
            </p>

            {i.status === "COMPLETED" ? (
              <div className="ip-feedback">
                <p className="ip-meta">
                  Rating {i.rating} of 5 · {i.recommendation ? i.recommendation.replace("_", " ").toLowerCase() : "no recommendation"}
                </p>
                {i.feedback ? <p>{i.feedback}</p> : null}
              </div>
            ) : null}
            {i.status === "CANCELLED" && i.cancelReason ? <p className="ip-meta">Reason: {i.cancelReason}</p> : null}

            {i.status === "SCHEDULED" ? (
              <div className="cv-actions">
                <button className="secondary-button" type="button" onClick={() => setDraftFor(draftFor === i.id ? null : i.id)}>
                  {draftFor === i.id ? "Hide invitation" : "Invitation text"}
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={pending}
                  onClick={() => setCancelFor(i.id)}
                >
                  Cancel
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm("Mark this candidate as a no-show?")) run(() => markNoShow(i.id));
                  }}
                >
                  No-show
                </button>
              </div>
            ) : null}
            {draftFor === i.id ? renderDraft(i) : null}
            {cancelFor === i.id ? (
              <ActionDialog
                title="Cancel this interview?"
                description={`This will notify the workflow that the interview with ${candidateName} will not take place.`}
                reasonLabel="Reason for cancelling"
                reasonPlaceholder="For example: candidate requested a different time"
                confirmLabel="Cancel interview"
                pendingLabel="Cancelling..."
                tone="danger"
                pending={pending}
                error={error}
                onConfirm={(reason) => cancel(i, reason)}
                onClose={() => {
                  setCancelFor(null);
                  setError(null);
                }}
              />
            ) : null}
          </li>
        ))}
      </ul>

      {canSchedule && !manualOpen ? (
        <button className="secondary-button" type="button" onClick={() => setManualOpen(true)}>
          {stage === "INTERVIEWING" ? "Schedule another interview" : "Schedule an interview"}
        </button>
      ) : null}

      {canSchedule && manualOpen ? (
        <form className="ip-form" onSubmit={submit}>
          <h3>{stage === "INTERVIEWING" ? "Schedule another interview" : "Schedule an interview"}</h3>
          <div className="ip-grid">
            <label className="ds-field">
              <span>Interviewer</span>
              <select className="ds-select" name="interviewerId" required defaultValue={defaultInterviewerId ?? ""}>
                <option value="" disabled>Choose an interviewer</option>
                {interviewerOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role === "MANAGER" ? "Manager" : "HR"})</option>
                ))}
              </select>
            </label>
            <label className="ds-field">
              <span>Date and time</span>
              <input className="ds-input" name="when" type="datetime-local" required />
            </label>
            <label className="ds-field">
              <span>Duration (minutes)</span>
              <input className="ds-input" name="durationMin" type="number" min={15} max={480} step={5} defaultValue={45} required />
            </label>
            <label className="ds-field">
              <span>Format</span>
              <select className="ds-select" name="mode" defaultValue="VIDEO">
                <option value="VIDEO">Video call</option>
                <option value="ONSITE">On site</option>
                <option value="PHONE">Phone call</option>
              </select>
            </label>
            <label className="ds-field ip-wide">
              <span>Meeting link or location (not needed for phone)</span>
              <input className="ds-input" name="locationOrLink" maxLength={300} />
            </label>
          </div>
          <div className="cv-actions">
            <button className="primary-button" type="submit" disabled={pending}>
              {pending ? "Scheduling..." : "Schedule interview"}
            </button>
            <button className="secondary-button" type="button" disabled={pending} onClick={() => setManualOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {offerDialog ? (
        <ActionDialog
          title={`Make an offer to ${candidateName}?`}
          description="The manager will review this offer before HR can complete the hire."
          confirmLabel="Make offer"
          pendingLabel="Making offer..."
          pending={pending}
          error={error}
          onConfirm={(note) => {
            run(() => makeOffer(matchId, note));
            setOfferDialog(false);
          }}
          onClose={() => {
            setOfferDialog(false);
            setError(null);
          }}
        />
      ) : null}
    </section>
  );
}
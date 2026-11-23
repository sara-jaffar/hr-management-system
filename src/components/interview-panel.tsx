"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelInterview, fastForwardInterview, markNoShow, scheduleInterview } from "@/app/actions/interviews";
import { ActionDialog } from "@/components/action-dialog";
import { EmailDraftBox } from "@/components/email-draft-box";
import { LocalDateTime } from "@/components/local-date-time";
import { MakeOfferButton } from "@/components/make-offer-button";
import type { ApplicationStage } from "@/generated/prisma/enums";
import { interviewDraft, offerDraft } from "@/lib/recruitment-emails";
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

const IS_DEV = process.env.NODE_ENV !== "production";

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
  const [pending, startTransition] = useTransition();

  const canSchedule = stage === "SHORTLISTED" || stage === "INTERVIEWING";
  const canOffer = stage === "INTERVIEWING";
  const hasOffer = stage === "OFFERED";

  function run(action: () => Promise<ActionResult<null>>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      window.dispatchEvent(new Event("recruitment-changed"));
      router.refresh();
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
      window.dispatchEvent(new Event("recruitment-changed"));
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
    return <EmailDraftBox to={candidateEmail} subject={draft.subject} body={draft.body} template="interview" />;
  }

  function cancel(i: InterviewItem, reason: string) {
    run(() => cancelInterview(i.id, reason));
    setCancelFor(null);
  }

  // Nothing to show before an interview exists, unless HR is expected to schedule it.
  if (interviews.length === 0 && !canSchedule) return null;

  const offerEmail = hasOffer ? offerDraft({ name: candidateName, jobTitle }) : null;

  return (
    <section className="panel ip-panel no-print" aria-labelledby="interviews-heading">
      <div className="ip-head">
        <h2 id="interviews-heading">Interviews</h2>
        {canOffer ? (
          <MakeOfferButton
            matchId={matchId}
            name={candidateName}
            hasEmail={Boolean(candidateEmail)}
            disabled={pending}
          />
        ) : null}
      </div>

      {canOffer && !candidateEmail ? (
        <p className="form-error" role="note">
          This candidate has no email address on their CV, so an offer cannot be sent.
        </p>
      ) : null}

      {offerEmail ? (
        <div className="ip-item">
          <h3>Offer email</h3>
          <p className="dialog-sub">
            The offer is recorded. Review the message and send it to the candidate (in development it is printed in
            the server console).
          </p>
          <EmailDraftBox to={candidateEmail} subject={offerEmail.subject} body={offerEmail.body} template="offer" />
        </div>
      ) : null}

      {interviews.length === 0 ? <p className="dialog-sub">No interview scheduled yet.</p> : null}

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
                  {draftFor === i.id ? "Hide invitation email" : "Invitation email"}
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={pending}
                  onClick={() => setCancelFor(i.id)}
                >
                  Cancel interview
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm("Mark this candidate as a no-show?")) run(() => markNoShow(i.id));
                  }}
                >
                  Mark as no-show
                </button>
                {IS_DEV && new Date(i.scheduledAt).getTime() > Date.now() ? (
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={pending}
                    title="Development only: start this interview now so feedback can be given."
                    onClick={() => run(() => fastForwardInterview(i.id))}
                  >
                    Skip wait (dev)
                  </button>
                ) : null}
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
    </section>
  );
}
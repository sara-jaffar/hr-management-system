"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { hireCandidate, regenerateHireInvite, type HireOutcome, type InviteOutcome } from "@/app/actions/hire";
import { setApplicationStage } from "@/app/actions/recruitment";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmailDraftBox } from "@/components/email-draft-box";
import type { ApplicationStage } from "@/generated/prisma/enums";
import { inviteDraft } from "@/lib/recruitment-emails";
import type { PanelData } from "@/lib/recruitment-interviews";

type Props = {
  matchId: string;
  stage: ApplicationStage;
  jobTitle: string;
  defaultName: string;
  defaultEmail: string;
  headcount: number;
  hiredCount: number;
  hiredUser: PanelData["hiredUser"];
  placement: PanelData["placement"];
};

export function HirePanel({
  matchId,
  stage,
  defaultName,
  defaultEmail,
  headcount,
  hiredCount,
  hiredUser,
  placement,
}: Props) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accepted, setAccepted] = useState(false); // HR recorded that the candidate said yes
  const [declineOpen, setDeclineOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<(InviteOutcome & { placement?: string | null }) | null>(null);
  const [pending, startTransition] = useTransition();

  const filled = hiredCount >= headcount;

  function hire() {
    setError(null);
    startTransition(async () => {
      const result = await hireCandidate({ matchId, name, email, startDate });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOutcome(result.data satisfies HireOutcome);
      window.dispatchEvent(new Event("recruitment-changed"));
      router.refresh();
    });
  }

  function decline() {
    setError(null);
    startTransition(async () => {
      const result = await setApplicationStage(matchId, "WITHDRAWN", "Candidate declined the offer");
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDeclineOpen(false);
      window.dispatchEvent(new Event("recruitment-changed"));
      router.refresh();
    });
  }

  function regenerate() {
    setError(null);
    startTransition(async () => {
      const result = await regenerateHireInvite(matchId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOutcome(result.data);
    });
  }

  const draft = outcome
    ? inviteDraft({
        name: outcome.name,
        jobTitle: outcome.jobTitle,
        placement: outcome.placement ?? (placement ? `${placement.departmentName} › ${placement.positionTitle}` : null),
        inviteUrl: outcome.inviteUrl,
        expiresText: new Date(outcome.expiresAt).toLocaleDateString(undefined, { dateStyle: "long" }),
      })
    : null;

  return (
    <section className="panel ip-panel no-print" aria-labelledby="hire-heading">
      <div className="ip-head">
        <h2 id="hire-heading">{stage === "HIRED" ? "Hired" : "Offer response"}</h2>
        <span className="ip-meta">{hiredCount} of {headcount} openings filled</span>
      </div>

      {stage === "OFFERED" && !accepted ? (
        <>
          <p className="dialog-sub">
            The offer is recorded. Once the offer email has been sent (see the Interviews panel) and the candidate
            replies, record their answer here.
          </p>
          <div className="cv-actions">
            <button className="primary-button" type="button" disabled={pending} onClick={() => setAccepted(true)}>
              Candidate accepted
            </button>
            <button className="secondary-button" type="button" disabled={pending} onClick={() => setDeclineOpen(true)}>
              Candidate declined
            </button>
          </div>
        </>
      ) : null}

      {stage === "OFFERED" && accepted ? (
        <>
          <p className="dialog-sub">
            Hiring creates their account and a one-time invitation link, fills their profile from the CV, and{" "}
            {placement
              ? `places them in ${placement.departmentName} › ${placement.positionTitle}.`
              : "sends them to the unassigned queue to be placed in a department (this job has no department and position set)."}
          </p>
          <div className="ip-grid">
            <label className="ds-field">
              <span>Full name</span>
              <input className="ds-input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} disabled={pending} />
            </label>
            <label className="ds-field">
              <span>Email</span>
              <input className="ds-input" type="email" value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} disabled={pending} />
            </label>
            <label className="ds-field">
              <span>Start date</span>
              <input className="ds-input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={pending} />
            </label>
          </div>
          {filled ? <p className="form-error" role="note">All openings are filled. Increase the number of openings on the job first.</p> : null}
          <div className="cv-actions">
            <button className="primary-button" type="button" disabled={pending || filled || !name.trim() || !email.trim()} onClick={hire}>
              {pending ? "Hiring..." : "Hire and create invitation"}
            </button>
            <button className="secondary-button" type="button" disabled={pending} onClick={() => setAccepted(false)}>
              Back
            </button>
          </div>
        </>
      ) : null}

      {stage === "HIRED" && hiredUser ? (
        hiredUser.status === "INVITED" ? (
          <>
            <p className="dialog-sub">
              {hiredUser.name} has not set a password yet. The link is shown only once, so create a new one if it was lost.
            </p>
            <button className="secondary-button" type="button" disabled={pending} onClick={regenerate}>
              {pending ? "Working..." : "Create a new invite link"}
            </button>
          </>
        ) : hiredUser.status === "DISABLED" ? (
          <p className="dialog-sub">
            {hiredUser.name}&apos;s account has been deactivated. This application stays as Hired for the record.
            To bring them back, reactivate them from{" "}
            <Link className="table-action-link" href="/admin/deactivated">Deactivated people</Link>.
          </p>
        ) : (
          <p className="dialog-sub">
            {hiredUser.name} has an active account.{" "}
            <Link className="table-action-link" href={`/admin/profiles/${hiredUser.id}`}>View profile</Link>
          </p>
        )
      ) : null}

      {outcome && draft ? (
        <div className="ip-result">
          <p className="dialog-sub">
            Copy this now. The invite link is shown only once and expires on{" "}
            {new Date(outcome.expiresAt).toLocaleDateString(undefined, { dateStyle: "long" })}.
          </p>
          <EmailDraftBox
            key={outcome.inviteUrl}
            to={outcome.email}
            subject={draft.subject}
            body={draft.body}
            template="welcome"
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={declineOpen}
        title={`Mark the offer as declined?`}
        confirmLabel="Yes, declined"
        pendingLabel="Saving..."
        pending={pending}
        onConfirm={decline}
        onCancel={() => {
          if (!pending) setDeclineOpen(false);
        }}
      >
        <p>This records that {defaultName} declined the offer and closes their application.</p>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </ConfirmDialog>

      {error && !declineOpen ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}
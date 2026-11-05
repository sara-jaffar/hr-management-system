"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { hireCandidate, regenerateHireInvite, type HireOutcome, type InviteOutcome } from "@/app/actions/hire";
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
  offerDecision: "ACCEPTED" | "DECLINED" | null;
};

export function HirePanel({
  matchId,
  stage,
  jobTitle,
  defaultName,
  defaultEmail,
  headcount,
  hiredCount,
  hiredUser,
  placement,
  offerDecision,
}: Props) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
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
        <h2 id="hire-heading">{stage === "HIRED" ? "Hired" : "Hire"}</h2>
        <span className="ip-meta">{hiredCount} of {headcount} openings filled</span>
      </div>

      {stage === "OFFERED" ? (
        offerDecision !== "ACCEPTED" ? (
          <p className="rv-banner is-warn">
            {offerDecision === "DECLINED"
              ? "The department manager declined this offer. Reject or resolve the offer before continuing."
              : "Waiting for the department manager to approve this offer before hiring can continue."}
          </p>
        ) : <>
          <p className="dialog-sub">
            Hiring creates their account and an invitation link, fills their profile from the CV, and{" "}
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
          <button className="primary-button" type="button" disabled={pending || filled || !name.trim() || !email.trim()} onClick={hire}>
            {pending ? "Hiring..." : "Hire and create invitation"}
          </button>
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
          <EmailDraftBox key={outcome.inviteUrl} to={outcome.email} subject={draft.subject} body={draft.body} />
        </div>
      ) : null}

      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmSlot, requestNewTimes } from "@/app/actions/interviews";
import { respondToOffer } from "@/app/actions/review";
import { LocalDateTime } from "@/components/local-date-time";
import type { ApplicationStage } from "@/generated/prisma/enums";
import type { ReviewInfo } from "@/lib/recruitment-interviews";
import { MODE_LABEL } from "@/lib/recruitment-labels";

type Props = {
  matchId: string;
  stage: ApplicationStage;
  candidateName: string;
  review: ReviewInfo;
};

export function ManagerReviewPanel({ matchId, stage, candidateName, review }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [offerAction, setOfferAction] = useState<"ACCEPTED" | "DECLINED" | null>(null);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  if (stage === "OFFERED") {
    return (
      <section className="panel ip-panel no-print" aria-labelledby="offer-review-heading">
        <div className="ip-head">
          <h2 id="offer-review-heading">Offer review</h2>
          <span className="status-pill status-pending">{review.offerDecision ? `Offer ${review.offerDecision.toLowerCase()}` : "Awaiting your response"}</span>
        </div>
        {review.offerDecision ? (
          <p className="dialog-sub">
            You {review.offerDecision.toLowerCase()} this offer.{review.offerNote ? ` Note: ${review.offerNote}` : ""}
          </p>
        ) : (
          <>
            <p className="dialog-sub">HR made an offer for {candidateName}. Accept it to allow HR to complete the hire, or decline it so HR can close the offer.</p>
            <div className="cv-actions">
              <button className="primary-button" type="button" disabled={pending} onClick={() => setOfferAction("ACCEPTED")}>Accept offer</button>
              <button className="secondary-button btn-danger-outline" type="button" disabled={pending} onClick={() => setOfferAction("DECLINED")}>Decline offer</button>
            </div>
            {offerAction ? (
              <div className="rv-ask">
                <label className="ds-field">
                  <span>{offerAction === "ACCEPTED" ? "Optional note" : "Why are you declining this offer?"}</span>
                  <textarea className="ds-input" rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} disabled={pending} required={offerAction === "DECLINED"} />
                </label>
                <button className="primary-button" type="button" disabled={pending || (offerAction === "DECLINED" && note.trim().length < 3)} onClick={() => {
                  startTransition(async () => {
                    const result = await respondToOffer(matchId, offerAction, note);
                    if (!result.ok) setError(result.message);
                    else router.refresh();
                  });
                }}>
                  {pending ? "Saving..." : "Confirm response"}
                </button>
              </div>
            ) : null}
          </>
        )}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </section>
    );
  }
  if (stage !== "SHORTLISTED") return null;

  function confirm(slotId: string) {
    setError(null);
    startTransition(async () => {
      const result = await confirmSlot(slotId);
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  function askForNewTimes() {
    setError(null);
    startTransition(async () => {
      const result = await requestNewTimes(matchId, note);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setAsking(false);
      setNote("");
      router.refresh();
    });
  }

  const manager = review.managerName;

  return (
    <section className="panel ip-panel no-print" aria-labelledby="mr-heading">
      <div className="ip-head">
        <h2 id="mr-heading">Manager review</h2>
        {manager ? <span className="ip-meta">Department manager: {manager}</span> : null}
      </div>

      {!manager ? (
        <p className="rv-banner is-info">
          This job has no department manager, so nobody reviews candidates before the interview. Schedule the interview yourself below.
        </p>
      ) : review.decision === null ? (
        <p className="rv-banner is-warn">
          Waiting for {manager} to review {candidateName}. They can see the match, the reasons and the CV, and will either pass or propose interview times.
        </p>
      ) : review.decision === "DECLINED" ? (
        <>
          <p className="rv-banner is-danger">
            <strong>{manager} passed on this candidate.</strong>
            {review.note ? ` Reason: ${review.note}` : ""}
          </p>
          <p className="ip-meta">Reject the candidate above, or move them back to suggested if you disagree. You can still schedule manually below.</p>
        </>
      ) : review.slots.length === 0 ? (
        <>
          <p className="rv-banner is-warn">Waiting for {manager} to propose new times.</p>
          {review.scheduleNote ? <p className="ip-meta">Your request: {review.scheduleNote}</p> : null}
        </>
      ) : (
        <>
          <p className="dialog-sub">
            {manager} wants to interview {candidateName} and proposed these times. Call the candidate (phone and email are under Candidate details), then confirm the time they accepted.
          </p>
          <ul className="rv-slots">
            {review.slots.map((slot) => (
              <li className="rv-slot" key={slot.id}>
                <div className="rv-slot-main">
                  <strong><LocalDateTime iso={slot.startsAt} /></strong>
                  <span className="ip-meta">
                    {MODE_LABEL[slot.mode]} · {slot.durationMin} min{slot.locationOrLink ? ` · ${slot.locationOrLink}` : ""}
                  </span>
                </div>
                <button
                  className="primary-button"
                  type="button"
                  disabled={pending}
                  onClick={() => confirm(slot.id)}
                  aria-label={`Confirm the interview time ${new Date(slot.startsAt).toUTCString()}`}
                >
                  {pending ? "Working..." : "Candidate accepted this"}
                </button>
              </li>
            ))}
          </ul>

          {asking ? (
            <div className="rv-ask">
              <label className="ds-field">
                <span>What should the manager know? (for example the candidate&apos;s availability)</span>
                <textarea className="ds-input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} disabled={pending} />
              </label>
              <div className="cv-actions">
                <button className="primary-button" type="button" disabled={pending || note.trim().length < 3} onClick={askForNewTimes}>
                  {pending ? "Sending..." : "Ask for new times"}
                </button>
                <button className="secondary-button" type="button" disabled={pending} onClick={() => setAsking(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button className="secondary-button" type="button" disabled={pending} onClick={() => setAsking(true)}>
                None of these work
              </button>
            </div>
          )}
        </>
      )}

      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setApplicationStage } from "@/app/actions/recruitment";
import type { ApplicationStage } from "@/generated/prisma/enums";

type Props = {
  matchId: string;
  stage: ApplicationStage;
  name: string;
  jobOpen: boolean;
};

export function CandidateStageActions({ matchId, stage, name, jobOpen }: Props) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(to: "SUGGESTED" | "SHORTLISTED" | "REJECTED", note?: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await setApplicationStage(matchId, to, note);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setRejecting(false);
      setReason("");
      router.refresh();
    });
  }

  const canShortlist = stage === "SUGGESTED" && jobOpen;
  const canUnshortlist = stage === "SHORTLISTED";
  const canReject = stage === "SUGGESTED" || stage === "SHORTLISTED";

  // Interviewing, offered and hired are handled by the interview and hire flows.
  if (!canShortlist && !canUnshortlist && !canReject) return <span className="cv-muted">-</span>;

  if (rejecting) {
    return (
      <div className="cv-actions">
        <label className="sr-only" htmlFor={`reject-${matchId}`}>Reason for rejecting {name}</label>
        <input
          id={`reject-${matchId}`}
          type="text"
          maxLength={500}
          placeholder="Reason (required)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={pending}
        />
        <button className="danger-button" type="button" disabled={pending || !reason.trim()} onClick={() => move("REJECTED", reason)}>
          {pending ? "Working..." : "Confirm"}
        </button>
        <button className="secondary-button" type="button" disabled={pending} onClick={() => setRejecting(false)}>
          Cancel
        </button>
        <span className="cv-message" role="status">{message}</span>
      </div>
    );
  }

  return (
    <div className="cv-actions">
      {canShortlist ? (
        <button className="secondary-button" type="button" disabled={pending} onClick={() => move("SHORTLISTED")} aria-label={`Shortlist ${name}`}>
          {pending ? "Working..." : "Shortlist"}
        </button>
      ) : null}
      {canUnshortlist ? (
        <button className="secondary-button" type="button" disabled={pending} onClick={() => move("SUGGESTED")} aria-label={`Remove ${name} from the shortlist`}>
          {pending ? "Working..." : "Unshortlist"}
        </button>
      ) : null}
      {canReject ? (
        <button className="danger-button" type="button" disabled={pending} onClick={() => setRejecting(true)} aria-label={`Reject ${name}`}>
          Reject
        </button>
      ) : null}
      <span className="cv-message" role="status">{message}</span>
    </div>
  );
}
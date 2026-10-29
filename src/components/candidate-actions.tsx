"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteCandidate, reanalyzeCandidate } from "@/app/actions/recruitment";

type Props = {
  candidateId: string;
  name: string;
  hasFile: boolean;
  canManage: boolean;
  needsReanalysis?: boolean;
  compact?: boolean;
  afterDeleteHref?: string;
};

export function CandidateActions({
  candidateId,
  name,
  hasFile,
  canManage,
  needsReanalysis = false,
  compact = false,
  afterDeleteHref,
}: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reanalyze() {
    setMessage(null);
    startTransition(async () => {
      const result = await reanalyzeCandidate(candidateId);
      if (!result.ok) setMessage(result.message);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(`Delete ${name} and their stored CV? This cannot be undone.`)) return;
    setMessage(null);
    startTransition(async () => {
      const result = await deleteCandidate(candidateId);
      if (!result.ok) setMessage(result.message);
      else if (afterDeleteHref) router.push(afterDeleteHref);
      else router.refresh();
    });
  }

  return (
    <div className="cv-actions">
      {hasFile ? (
        <>
          <a className="cv-link" href={`/recruitment/cv/${candidateId}`} target="_blank" rel="noopener noreferrer" aria-label={`Open CV for ${name} in a new tab`}>
            Open
          </a>
          <a className="cv-link" href={`/recruitment/cv/${candidateId}?download=1`} aria-label={`Download CV for ${name}`}>
            Download
          </a>
        </>
      ) : (
        <span className="cv-muted">No file stored</span>
      )}
      {!compact && canManage ? (
        <>
          {hasFile ? (
            <button className="secondary-button" type="button" disabled={pending} onClick={reanalyze}>
              {pending ? "Working..." : needsReanalysis ? "Upgrade analysis" : "Re-analyze"}
            </button>
          ) : null}
          <button className="danger-button" type="button" disabled={pending} onClick={remove}>
            Delete
          </button>
        </>
      ) : null}
      <span className="cv-message" role="status">{message}</span>
    </div>
  );
}
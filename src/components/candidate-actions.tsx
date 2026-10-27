"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteCandidate } from "@/app/actions/recruitment";

type Props = { candidateId: string; hasFile: boolean; canManage: boolean };

export function CandidateActions({ candidateId, hasFile, canManage }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    if (!window.confirm("Delete this candidate and their stored CV? This cannot be undone.")) return;
    startTransition(async () => {
      const result = await deleteCandidate(candidateId);
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  return (
    <div className="admin-row-actions">
      {hasFile ? (
        <>
          <a className="table-action-link" href={`/recruitment/cv/${candidateId}`} target="_blank" rel="noopener noreferrer">
            Open
          </a>
          <a className="table-action-link" href={`/recruitment/cv/${candidateId}?download=1`}>
            Download
          </a>
        </>
      ) : (
        <span className="action-reason" title="Uploaded before file storage existed. Upload it again to store it.">
          No file stored
        </span>
      )}
      {canManage ? (
        <button className="table-action-danger" type="button" disabled={pending} onClick={remove}>
          {pending ? "Deleting..." : "Delete"}
        </button>
      ) : null}
      {error ? <span className="admin-inline-error">{error}</span> : null}
    </div>
  );
}
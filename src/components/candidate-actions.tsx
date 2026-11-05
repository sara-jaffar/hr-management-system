"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { deleteCandidate, reanalyzeCandidate } from "@/app/actions/recruitment";
import { ActionDialog } from "@/components/action-dialog";
import { IconLink } from "@/components/row-actions";

type Props = {
  candidateId: string;
  name: string;
  hasFile: boolean;
  canManage: boolean;
  needsReanalysis?: boolean;
  compact?: boolean;
  afterDeleteHref?: string;
  showFileActions?: boolean;
};

export function CandidateActions({
  candidateId,
  name,
  hasFile,
  canManage,
  needsReanalysis = false,
  compact = false,
  afterDeleteHref,
  showFileActions = true,
}: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [analyzing, startAnalyze] = useTransition();
  const [removing, startRemove] = useTransition();

  function reanalyze() {
    setMessage(null);
    startAnalyze(async () => {
      const result = await reanalyzeCandidate(candidateId);
      if (!result.ok) {
        setMessage({ text: result.message, ok: false });
        return;
      }
      setMessage({ text: "Analysis updated.", ok: true });
      router.refresh();
    });
  }

  function remove() {
    setMessage(null);
    startRemove(async () => {
      const result = await deleteCandidate(candidateId);
      if (!result.ok) {
        setMessage({ text: result.message, ok: false });
        return;
      }
      setDeleting(false);
      if (afterDeleteHref) router.push(afterDeleteHref);
      else router.refresh();
    });
  }

  /* Table rows: one icon. Everything else lives on the candidate page. */
  if (compact) {
    return hasFile ? (
      <IconLink label={`Open CV for ${name} in a new tab`} href={`/recruitment/cv/${candidateId}`} newTab>
        <FileText aria-hidden size={17} />
      </IconLink>
    ) : (
      <span className="icon-btn is-disabled" title="No CV stored" aria-label="No CV stored">
        <FileText aria-hidden size={17} />
      </span>
    );
  }

  return (
    <>
      <div className="action-row">
        {showFileActions && hasFile ? (
          <>
            <a
              className="secondary-button btn-sm"
              href={`/recruitment/cv/${candidateId}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open CV for ${name} in a new tab`}
            >
              Open CV
            </a>
            <a
              className="secondary-button btn-sm"
              href={`/recruitment/cv/${candidateId}?download=1`}
              aria-label={`Download CV for ${name}`}
            >
              Download
            </a>
          </>
        ) : showFileActions ? (
          <span className="cv-muted">No file stored</span>
        ) : null}

        {canManage && hasFile ? (
          <button
            className={`${needsReanalysis ? "primary-button" : "secondary-button"} btn-sm`}
            type="button"
            disabled={analyzing}
            onClick={reanalyze}
          >
            {analyzing ? "Analyzing..." : needsReanalysis ? "Upgrade analysis" : "Re-analyze"}
          </button>
        ) : null}

        {canManage ? (
          <button
            className="secondary-button btn-sm btn-danger-outline"
            type="button"
            disabled={analyzing}
            onClick={() => setDeleting(true)}
          >
            Delete
          </button>
        ) : null}
      </div>

      {message && !deleting ? (
        <p className={`action-feedback${message.ok ? " is-ok" : " is-error"}`} role="status">
          {message.text}
        </p>
      ) : null}

      {deleting ? (
        <ActionDialog
          title={`Delete ${name}?`}
          description="This permanently removes the candidate and their stored CV from every job. This cannot be undone."
          confirmLabel="Delete candidate"
          pendingLabel="Deleting..."
          tone="danger"
          pending={removing}
          error={message && !message.ok ? message.text : null}
          onConfirm={remove}
          onClose={() => {
            setDeleting(false);
            setMessage(null);
          }}
        />
      ) : null}
    </>
  );
}
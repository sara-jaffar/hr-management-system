"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type Props = {
  title: string;
  description?: string;
  confirmLabel: string;
  pendingLabel?: string;
  tone?: "danger" | "primary";
  /** When set, a required reason box is shown. */
  reasonLabel?: string;
  reasonPlaceholder?: string;
  pending: boolean;
  error?: string | null;
  onConfirm: (reason: string) => void;
  onClose: () => void;
};

export function ActionDialog({
  title,
  description,
  confirmLabel,
  pendingLabel = "Working...",
  tone = "primary",
  reasonLabel,
  reasonPlaceholder,
  pending,
  error,
  onConfirm,
  onClose,
}: Props) {
  const id = useId();
  const [reason, setReason] = useState("");
  const needsReason = reasonLabel !== undefined;
  const disabled = pending || (needsReason && reason.trim().length === 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [pending, onClose]);

  return createPortal(
    <div
      className="dpt-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onClose();
      }}
    >
      <div className="dpt-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <div className="dpt-modal-head">
          <div>
            <h2 id={`${id}-title`}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button type="button" className="dpt-close" aria-label="Close" disabled={pending} onClick={onClose}>
            <X aria-hidden size={18} />
          </button>
        </div>

        <form
          className="dpt-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!disabled) onConfirm(reason.trim());
          }}
        >
          {needsReason ? (
            <label className="ds-field">
              <span>{reasonLabel}</span>
              <textarea
                className="ds-input dialog-textarea"
                rows={4}
                maxLength={500}
                placeholder={reasonPlaceholder}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={pending}
                autoFocus
                required
              />
              <small className="dialog-count">{reason.length}/500</small>
            </label>
          ) : null}

          {error ? <p className="dpt-error" role="alert">{error}</p> : null}

          <div className="dpt-form-actions">
            <button type="button" className="secondary-button" disabled={pending} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={tone === "danger" ? "danger-button" : "primary-button"} disabled={disabled}>
              {pending ? pendingLabel : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
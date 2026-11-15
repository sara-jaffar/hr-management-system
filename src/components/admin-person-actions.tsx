"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deactivateEmployee } from "@/app/actions/employees";

const REASONS = ["Resignation", "Contract ended", "Termination", "Retirement", "Other"] as const;

export function DeactivateEmployeeButton({
  employeeId,
  employeeName,
}: {
  employeeId: string;
  employeeName?: string;
}) {
  const router = useRouter();
  const titleId = useId();
  const firstField = useRef<HTMLSelectElement>(null);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [details, setDetails] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setOpen(false);
    setError(null);
    setCategory("");
    setDetails("");
  }

  function close() {
    if (!pending) reset();
  }

  useEffect(() => {
    if (!open) return;
    firstField.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) {
        setOpen(false);
        setError(null);
        setCategory("");
        setDetails("");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, pending]);

  const trimmed = details.trim();
  const canSubmit = category !== "" && (category !== "Other" || trimmed.length >= 3);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit || pending) return;
    setPending(true);
    setError(null);
    try {
      const reason = trimmed ? `${category}: ${trimmed}` : category;
      await deactivateEmployee({ id: employeeId, reason });
      setPending(false);
      reset();
      router.refresh();
    } catch (err) {
      setPending(false);
      setError(err instanceof Error ? err.message : "Unable to deactivate this employee.");
    }
  }

  return (
    <>
      <span className="admin-row-action">
        <button className="table-action-link danger" onClick={() => setOpen(true)} type="button">
          Deactivate
        </button>
      </span>

      {open
        ? createPortal(
            <div
              className="dpt-overlay"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) close();
              }}
            >
              <div className="dpt-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
                <div className="dpt-modal-head">
                  <div>
                    <h2 id={titleId}>Deactivate account</h2>
                    <p>{employeeName ? `You are deactivating ${employeeName}.` : "You are deactivating this account."}</p>
                  </div>
                  <button className="dpt-close" type="button" aria-label="Close" onClick={close}>
                    ×
                  </button>
                </div>

                <form className="dpt-form" onSubmit={(e) => void submit(e)}>
                  <label className="ds-field">
                    <span>Reason</span>
                    <select
                      ref={firstField}
                      className="ds-select"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      disabled={pending}
                    >
                      <option value="">Choose a reason</option>
                      {REASONS.map((reason) => (
                        <option key={reason} value={reason}>{reason}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ds-field">
                    <span>
                      Details <small>{category === "Other" ? "(required)" : "(optional)"}</small>
                    </span>
                    <textarea
                      className="ds-input reason-textarea"
                      value={details}
                      maxLength={400}
                      onChange={(e) => setDetails(e.target.value)}
                      disabled={pending}
                      placeholder="Add context for the audit log"
                    />
                  </label>

                  <div className="deactivate-effects-box">
                    <p className="deactivate-effects-title">What happens next</p>
                    <ul className="deactivate-effects">
                      <li>They are signed out immediately and cannot log in.</li>
                      <li>Their pending leave requests are cancelled.</li>
                      <li>Their direct reports are left without a manager.</li>
                      <li>You can reactivate them later from the Deactivated page.</li>
                    </ul>
                  </div>

                  {error ? <p className="dpt-error" role="alert">{error}</p> : null}

                  <div className="dpt-form-actions">
                    <button className="secondary-button" type="button" onClick={close} disabled={pending}>
                      Cancel
                    </button>
                    <button className="danger-button" type="submit" disabled={!canSubmit || pending}>
                      {pending ? "Deactivating..." : "Deactivate account"}
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
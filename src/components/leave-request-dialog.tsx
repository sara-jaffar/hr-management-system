"use client";

import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { LeaveRequestForm } from "@/components/leave-request-form";

export function LeaveRequestDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <>
      <button className="primary-button" onClick={() => setOpen(true)} type="button">
        Request leave
      </button>
      {open ? createPortal(
        <div className="leave-dialog-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }} role="presentation">
          <div aria-labelledby="leave-request-dialog-title" aria-modal="true" className="leave-dialog leave-request-dialog" role="dialog">
            <div className="leave-dialog-card">
            <div className="leave-dialog-heading">
              <div>
                <p className="eyebrow">NEW REQUEST</p>
                <h2 id="leave-request-dialog-title">Request leave</h2>
                <p>Sick leave is tracked separately. Other leave types use your annual balance.</p>
              </div>
              <button aria-label="Close request leave dialog" className="leave-dialog-close" onClick={() => setOpen(false)} type="button">×</button>
            </div>
            <LeaveRequestForm onSuccess={() => setOpen(false)} />
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

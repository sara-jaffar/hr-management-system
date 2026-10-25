"use client";

import { createPortal } from "react-dom";
import { useState } from "react";
import { LeaveRequestForm } from "@/components/leave-request-form";

export function LeaveRequestDialog() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="primary-button" onClick={() => setOpen(true)} type="button">
        Request leave
      </button>
      {open ? createPortal(
        <dialog aria-labelledby="leave-request-dialog-title" className="leave-dialog leave-request-dialog" open>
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
        </dialog>,
        document.body,
      ) : null}
    </>
  );
}

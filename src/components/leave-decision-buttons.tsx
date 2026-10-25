"use client";

import { useState } from "react";
import { decideLeaveRequest } from "@/app/actions/leave";

export function LeaveDecisionButtons({ id }: { id: string }) {
  const [comment, setComment] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision: "APPROVED" | "REJECTED") {
    if (decision === "REJECTED" && !comment.trim()) {
      setError("A rejection comment is required.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await decideLeaveRequest({ id, decision, comment });
    if (result.ok) window.location.reload();
    else {
      setError(result.message);
      setBusy(false);
    }
  }

  return (
    <div className="leave-actions">
      <button className="table-action-link" disabled={busy} onClick={() => decide("APPROVED")} type="button">Approve</button>
      <button className="table-action-danger" disabled={busy} onClick={() => setOpen(true)} type="button">Reject</button>
      {open ? (
        <dialog className="leave-dialog" open>
          <div className="leave-dialog-card">
            <h2>Reject leave request</h2>
            <p>Add a short explanation. The requester will be able to see it.</p>
            <label className="form-field"><span>Comment</span><textarea autoFocus maxLength={500} onChange={(event) => setComment(event.target.value)} required rows={4} value={comment} /></label>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <div className="leave-dialog-actions"><button className="secondary-button" onClick={() => setOpen(false)} type="button">Cancel</button><button className="table-action-danger" disabled={busy} onClick={() => decide("REJECTED")} type="button">Confirm rejection</button></div>
          </div>
        </dialog>
      ) : null}
      {error && !open ? <small className="admin-inline-error">{error}</small> : null}
    </div>
  );
}

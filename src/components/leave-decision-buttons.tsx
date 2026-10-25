"use client";

import { useState } from "react";
import { decideLeaveRequest } from "@/app/actions/leave";

export function LeaveDecisionButtons({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function decide(decision: "APPROVED" | "REJECTED") {
    setBusy(true);
    setError(null);
    try {
      await decideLeaveRequest({ id, decision });
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Decision could not be saved.");
      setBusy(false);
    }
  }
  return <div className="leave-actions"><button className="table-action-link" disabled={busy} onClick={() => decide("APPROVED")} type="button">Approve</button><button className="table-action-danger" disabled={busy} onClick={() => decide("REJECTED")} type="button">Reject</button>{error ? <small className="admin-inline-error">{error}</small> : null}</div>;
}

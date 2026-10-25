"use client";

import { useState } from "react";
import { cancelLeaveRequest } from "@/app/actions/leave";

export function LeaveCancelButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function cancel() {
    setBusy(true);
    const result = await cancelLeaveRequest({ id });
    if (result.ok) window.location.reload();
    else {
      setError(result.message);
      setBusy(false);
    }
  }
  return <span className="leave-cancel-wrap"><button className="table-action-danger" disabled={busy} onClick={cancel} type="button">Cancel</button>{error ? <small className="admin-inline-error">{error}</small> : null}</span>;
}

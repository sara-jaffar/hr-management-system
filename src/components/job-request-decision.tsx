"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideJobRequest } from "@/app/actions/recruitment";

export function JobRequestDecision({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function decide(decision: "APPROVE" | "REJECT") {
    setMessage(null);
    startTransition(async () => {
      const result = await decideJobRequest(jobId, decision, decision === "REJECT" ? reason : undefined);
      if (!result.ok) setMessage(result.message);
      else router.refresh();
    });
  }

  return (
    <section className="panel" aria-labelledby="request-heading">
      <h2 id="request-heading">Job request</h2>
      <p>
        A department manager asked for this job. Approving opens it and ranks everyone already in the CV pool against it.
        Rejecting sends your reason back to the manager.
      </p>

      {rejecting ? (
        <div className="cv-actions">
          <label className="sr-only" htmlFor="request-reject-reason">Reason for rejecting this request</label>
          <input
            id="request-reject-reason"
            type="text"
            maxLength={500}
            placeholder="Reason (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={pending}
          />
          <button className="danger-button" type="button" disabled={pending || !reason.trim()} onClick={() => decide("REJECT")}>
            {pending ? "Working..." : "Confirm rejection"}
          </button>
          <button className="secondary-button" type="button" disabled={pending} onClick={() => setRejecting(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="cv-actions">
          <button className="primary-button" type="button" disabled={pending} onClick={() => decide("APPROVE")}>
            {pending ? "Approving..." : "Approve and open"}
          </button>
          <button className="danger-button" type="button" disabled={pending} onClick={() => setRejecting(true)}>
            Reject
          </button>
        </div>
      )}
      <p className="cv-message" role="status">{message}</p>
    </section>
  );
}
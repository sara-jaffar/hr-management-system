"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideJobRequest } from "@/app/actions/recruitment";
import type { JobSummary } from "@/lib/recruitment-queries";

export function JobRequestQueue({ requests }: { requests: JobSummary[] }) {
  const router = useRouter();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function decide(id: string, decision: "APPROVE" | "REJECT") {
    setError(null);
    setActiveId(id);
    startTransition(async () => {
      const result = await decideJobRequest(id, decision, decision === "REJECT" ? reason : undefined);
      if (!result.ok) {
        setError({ id, message: result.message });
      } else {
        setRejectingId(null);
        setReason("");
        router.refresh();
      }
      setActiveId(null);
    });
  }

  return (
    <section className="rq-panel" aria-labelledby="requests-heading">
      <div className="rq-head">
        <h2 id="requests-heading">Requests awaiting approval</h2>
        <span className="rq-count" aria-label={`${requests.length} pending`}>{requests.length}</span>
      </div>

      <ul className="rq-list">
        {requests.map((r) => {
          const busy = pending && activeId === r.id;
          const rejecting = rejectingId === r.id;
          return (
            <li className="rq-item" key={r.id}>
              <div className="rq-main">
                <Link className="rq-title" href={`/recruitment/${r.id}`}>
                  {r.title}
                </Link>
                <p className="rq-meta">
                  {r.departmentName ?? "No department"} · {r.headcount} {r.headcount === 1 ? "opening" : "openings"} ·{" "}
                  {r.minYears > 0 ? `${r.minYears}+ years` : "No minimum experience"}
                </p>
                <p className="rq-meta">
                  {r.requestedByName ? `Requested by ${r.requestedByName} · ` : ""}
                  {r.createdAt.toISOString().slice(0, 10)}
                </p>
                {r.description ? <p className="rq-desc">{r.description}</p> : null}
                {r.requiredSkills.length > 0 ? (
                  <ul className="chip-row" aria-label={`Required skills for ${r.title}`}>
                    {r.requiredSkills.map((s) => (
                      <li className="chip" key={s}>{s}</li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="rq-actions">
                {rejecting ? (
                  <>
                    <label className="sr-only" htmlFor={`rq-reason-${r.id}`}>Reason for rejecting {r.title}</label>
                    <input
                      id={`rq-reason-${r.id}`}
                      type="text"
                      maxLength={500}
                      placeholder="Reason (required)"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      disabled={busy}
                    />
                    <div className="rq-buttons">
                      <button className="danger-button" type="button" disabled={busy || !reason.trim()} onClick={() => decide(r.id, "REJECT")}>
                        {busy ? "Working..." : "Confirm rejection"}
                      </button>
                      <button className="secondary-button" type="button" disabled={busy} onClick={() => setRejectingId(null)}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rq-buttons">
                    <button className="primary-button" type="button" disabled={pending} onClick={() => decide(r.id, "APPROVE")} aria-label={`Approve ${r.title}`}>
                      {busy ? "Approving..." : "Approve"}
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        setRejectingId(r.id);
                        setReason("");
                        setError(null);
                      }}
                      aria-label={`Reject ${r.title}`}
                    >
                      Reject
                    </button>
                  </div>
                )}
                {error?.id === r.id ? <p className="form-error" role="alert">{error.message}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
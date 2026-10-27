"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteJob, setJobStatus } from "@/app/actions/recruitment";
import { JobFormDialog, type JobValues } from "@/components/job-form-dialog";

export function JobActions({ job }: { job: JobValues & { status: "OPEN" | "CLOSED" } }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result = await setJobStatus(job.id, job.status === "OPEN" ? "CLOSED" : "OPEN");
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(`Delete "${job.title}" and all its match results? Candidates are kept.`)) return;
    startTransition(async () => {
      const result = await deleteJob(job.id);
      if (!result.ok) setError(result.message);
      else router.push("/recruitment");
    });
  }

  return (
    <div className="job-actions">
      <JobFormDialog job={job} />
      <button className="secondary-button" type="button" disabled={pending} onClick={toggle}>
        {job.status === "OPEN" ? "Close job" : "Reopen job"}
      </button>
      <button className="danger-button" type="button" disabled={pending} onClick={remove}>
        Delete
      </button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
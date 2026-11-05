"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteJob, setJobStatus } from "@/app/actions/recruitment";
import { JobFormDialog, type JobValues } from "@/components/job-form-dialog";
import type { JobStatus } from "@/generated/prisma/enums";
import type { DepartmentOption } from "@/lib/recruitment-queries";

type Props = {
  job: JobValues & { status: JobStatus };
  departments?: DepartmentOption[];
};

export function JobActions({ job, departments = [] }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Requested and rejected jobs are decided by HR on the request panel, not opened or closed here.
  const canToggle = job.status === "OPEN" || job.status === "CLOSED";

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await setJobStatus(job.id, job.status === "OPEN" ? "CLOSED" : "OPEN");
      if (!result.ok) setError(result.message);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(`Delete "${job.title}" and all its match results? Candidates are kept.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteJob(job.id);
      if (!result.ok) setError(result.message);
      else router.push("/recruitment");
    });
  }

  return (
    <div className="job-actions">
      <JobFormDialog job={job} departments={departments} />
      {canToggle ? (
        <button className="secondary-button" type="button" disabled={pending} onClick={toggle}>
          {job.status === "OPEN" ? "Close job" : "Reopen job"}
        </button>
      ) : null}
      <button className="danger-button" type="button" disabled={pending} onClick={remove}>
        Delete
      </button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
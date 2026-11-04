"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createJob, createJobRequest, updateJob } from "@/app/actions/recruitment";
import { SkillInput } from "@/components/skill-input";
import type { DepartmentOption } from "@/lib/recruitment-queries";

export type JobValues = {
  id: string;
  title: string;
  description: string | null;
  minYears: number;
  headcount: number;
  departmentId: string | null;
  positionId: string | null;
  requiredSkills: string[];
  niceToHave: string[];
};

type Props = {
  job?: JobValues;
  departments?: DepartmentOption[];
  // Manager mode: the department is fixed (departments[0]) and the job is sent to HR for approval.
  request?: boolean;
};

export function JobFormDialog({ job, departments = [], request = false }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [departmentId, setDepartmentId] = useState(job?.departmentId ?? "");
  const [pending, startTransition] = useTransition();
  const editing = Boolean(job);

  const positions = request
    ? (departments[0]?.positions ?? [])
    : (departments.find((d) => d.id === departmentId)?.positions ?? []);

  function open() {
    setError(null);
    setDepartmentId(job?.departmentId ?? "");
    setFormKey((k) => k + 1); // remount so the form starts from the saved values
    dialogRef.current?.showModal();
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = request
        ? await createJobRequest(formData)
        : job
          ? await updateJob(job.id, formData)
          : await createJob(formData);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      dialogRef.current?.close();
      router.refresh();
    });
  }

  const title = request ? "Request a job" : editing ? "Edit job" : "New job";
  const submitLabel = request ? "Send request" : editing ? "Save changes" : "Create job";

  return (
    <>
      <button className={editing ? "secondary-button" : "primary-button"} type="button" onClick={open}>
        {title}
      </button>
      <dialog className="job-dialog" ref={dialogRef}>
        <form className="job-form" key={formKey} onSubmit={handleSubmit}>
          <h2>{title}</h2>
          {request ? (
            <p className="dialog-sub">
              Sent to HR for approval{departments[0] ? ` for ${departments[0].name}` : ""}. CVs can only be matched after HR approves it.
            </p>
          ) : null}
          <label>
            Title
            <input name="title" required maxLength={120} defaultValue={job?.title} placeholder="Frontend Developer" />
          </label>
          <label>
            Description
            <textarea name="description" rows={3} maxLength={2000} defaultValue={job?.description ?? ""} />
          </label>

          {/* Department select only renders when options are provided, so a form without them never clears the saved department. */}
          {!request && departments.length > 0 ? (
            <label>
              Department
              <select name="departmentId" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Not set</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          {departments.length > 0 ? (
            <label>
              Position
              <select
                name="positionId"
                key={departmentId}
                disabled={positions.length === 0}
                defaultValue={departmentId === (job?.departmentId ?? "") ? (job?.positionId ?? "") : ""}
              >
                <option value="">Not set</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </label>
          ) : null}

          <SkillInput
            name="requiredSkills"
            label="Required skills"
            placeholder="React, TypeScript, SQL"
            initial={job?.requiredSkills}
          />
          <SkillInput
            name="niceToHave"
            label="Nice-to-have skills"
            placeholder="Docker, Prisma"
            initial={job?.niceToHave}
          />
          <label>
            Minimum years of experience
            <input name="minYears" type="number" min={0} max={40} defaultValue={job?.minYears ?? 0} />
          </label>
          <label>
            Number of openings
            <input name="headcount" type="number" min={1} max={100} defaultValue={job?.headcount ?? 1} />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="job-form-actions">
            <button className="secondary-button" type="button" onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <button className="primary-button" type="submit" disabled={pending}>
              {pending ? "Saving..." : submitLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
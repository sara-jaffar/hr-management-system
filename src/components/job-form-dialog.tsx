"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createJob, updateJob } from "@/app/actions/recruitment";
import { SkillInput } from "@/components/skill-input";

export type JobValues = {
  id: string;
  title: string;
  description: string | null;
  minYears: number;
  requiredSkills: string[];
  niceToHave: string[];
};

export function JobFormDialog({ job }: { job?: JobValues }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [pending, startTransition] = useTransition();
  const editing = Boolean(job);

  function open() {
    setError(null);
    setFormKey((k) => k + 1); // remount so the form starts from the saved values
    dialogRef.current?.showModal();
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = job ? await updateJob(job.id, formData) : await createJob(formData);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      dialogRef.current?.close();
      router.refresh();
    });
  }

  return (
    <>
      <button className={editing ? "secondary-button" : "primary-button"} type="button" onClick={open}>
        {editing ? "Edit job" : "New job"}
      </button>
      <dialog className="job-dialog" ref={dialogRef}>
        <form className="job-form" key={formKey} onSubmit={handleSubmit}>
          <h2>{editing ? "Edit job" : "New job"}</h2>
          <label>
            Title
            <input name="title" required maxLength={120} defaultValue={job?.title} placeholder="Frontend Developer" />
          </label>
          <label>
            Description
            <textarea name="description" rows={3} maxLength={2000} defaultValue={job?.description ?? ""} />
          </label>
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
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="job-form-actions">
            <button className="secondary-button" type="button" onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <button className="primary-button" type="submit" disabled={pending}>
              {pending ? "Saving..." : editing ? "Save changes" : "Create job"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
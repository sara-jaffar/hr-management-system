"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createJob } from "@/app/actions/recruitment";

export function JobFormDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const result = await createJob(formData);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setError(null);
      form.reset();
      dialogRef.current?.close();
      router.refresh();
    });
  }

  return (
    <>
      <button className="primary-button" type="button" onClick={() => dialogRef.current?.showModal()}>
        New job
      </button>
      <dialog className="job-dialog" ref={dialogRef}>
        <form className="job-form" onSubmit={handleSubmit}>
          <h2>New job</h2>
          <label>Title<input name="title" required maxLength={120} placeholder="Frontend Developer" /></label>
          <label>Description<textarea name="description" rows={3} maxLength={2000} /></label>
          <label>
            Required skills
            <textarea name="requiredSkills" rows={2} required placeholder="React, TypeScript, SQL" />
            <small>Separate with commas.</small>
          </label>
          <label>Nice-to-have skills<textarea name="niceToHave" rows={2} placeholder="Docker, Prisma" /></label>
          <label>Minimum years of experience<input name="minYears" type="number" min={0} max={40} defaultValue={0} /></label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="job-form-actions">
            <button className="secondary-button" type="button" onClick={() => dialogRef.current?.close()}>Cancel</button>
            <button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving..." : "Create job"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
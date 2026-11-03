"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { deleteDepartment, updateDepartment } from "@/app/actions/departments";

type Props = {
  department: { id: string; name: string; description: string | null; managerId: string | null };
  managers: { id: string; label: string }[];
};

export function DepartmentEditForm({ department, managers }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateDepartment({
        id: department.id,
        name: department.name,
        description: department.description,
        managerId: String(form.get("managerId") ?? "") || null,
      });
      setIsEditing(false);
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to update department.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="manager-edit-control">
      {isEditing ? (
        <form className="admin-form" onSubmit={save}>
          <label className="auth-field">Department manager<select defaultValue={department.managerId ?? ""} name="managerId"><option value="">No manager</option>{managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.label}</option>)}</select></label>
          <div className="department-row-actions"><button className="auth-submit" disabled={pending} type="submit">{pending ? "Saving..." : "Save changes"}</button><button className="secondary-button" disabled={pending} onClick={() => setIsEditing(false)} type="button">Cancel</button></div>
          {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
        </form>
      ) : (
        <button aria-label="Edit department manager" className="icon-button" onClick={() => setIsEditing(true)} title="Edit department manager" type="button">✎</button>
      )}
      {!isEditing && error ? <p className="auth-form-error" role="alert">{error}</p> : null}
    </div>
  );
}

export function DepartmentDeleteButton({ departmentId }: { departmentId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await deleteDepartment({ id: departmentId });
      router.push("/admin/departments");
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to delete department.");
      setPending(false);
    }
  }

  return (
    <div className="department-delete-control">
      <button aria-label="Delete department" className="icon-button danger-icon-button" disabled={pending} onClick={() => void remove()} title="Delete department" type="button">🗑</button>
      {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
    </div>
  );
}

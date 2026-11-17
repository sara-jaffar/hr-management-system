"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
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
        description: String(form.get("description") ?? "").trim() || null,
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
        <form className="manager-edit-panel" onSubmit={save}>
          <div className="manager-edit-panel-heading"><div><strong>Edit department</strong><span>Update the department details and manager assignment.</span></div><button aria-label="Close department editor" className="icon-button" disabled={pending} onClick={() => setIsEditing(false)} type="button">×</button></div>
          <label className="auth-field">Description<textarea defaultValue={department.description ?? ""} maxLength={500} name="description" rows={3} /></label>
          <label className="auth-field">Department manager<select defaultValue={department.managerId ?? ""} name="managerId"><option value="">No manager assigned</option>{managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.label}</option>)}</select></label>
          <div className="manager-edit-actions"><button className="auth-submit" disabled={pending} type="submit">{pending ? "Saving..." : "Save department"}</button><button className="secondary-button" disabled={pending} onClick={() => setIsEditing(false)} type="button">Cancel</button></div>
          {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
        </form>
      ) : (
        <button aria-label="Edit department manager" className="icon-button" onClick={() => setIsEditing(true)} title="Edit department manager" type="button"><Pencil size={16} strokeWidth={2} /></button>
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
      <button className="danger-button department-delete-button" disabled={pending} onClick={() => void remove()} type="button"><Trash2 size={16} strokeWidth={2} />{pending ? "Deleting..." : "Delete department"}</button>
      {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
    </div>
  );
}

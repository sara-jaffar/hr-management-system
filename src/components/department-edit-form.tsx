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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateDepartment({
        id: department.id,
        name: "",
        description: null,
        managerId: String(form.get("managerId") ?? "") || null,
      });
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to update department.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await deleteDepartment({ id: department.id });
      router.push("/admin/departments");
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to delete department.");
      setPending(false);
    }
  }

  return (
    <section className="panel department-detail-panel">
      <div className="workflow-table-toolbar"><div><h2>Department settings</h2><p>HR can change the department manager or details.</p></div></div>
      <form className="admin-form" onSubmit={save}>
        <input name="name" type="hidden" value={department.name} />
        <input name="description" type="hidden" value={department.description ?? ""} />
        <label className="auth-field">Manager<select defaultValue={department.managerId ?? ""} name="managerId"><option value="">No manager</option>{managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.label}</option>)}</select></label>
        <div className="department-row-actions"><button className="auth-submit" disabled={pending} type="submit">{pending ? "Saving..." : "Save changes"}</button><button className="table-action-danger" disabled={pending} onClick={() => void remove()} type="button">Delete department</button></div>
        {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
      </form>
    </section>
  );
}

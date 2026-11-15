"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { updateEmployee } from "@/app/actions/employees";

type Option = { id: string; label: string };

type EmployeeEditFormProps = {
  employee: {
    id: string;
    status: "ACTIVE" | "ON_LEAVE" | "UNASSIGNED" | "TERMINATED";
    startDate: string;
    phone: string | null;
    departmentId: string;
    positionId: string;
    managerId: string | null;
  };
  departments: Option[];
  positions: Option[];
  managers: Option[];
};

export function AdminEmployeeEditForm({ employee, departments, positions, managers }: EmployeeEditFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [pendingForm, setPendingForm] = useState<FormData | null>(null);

  async function save(form: FormData) {
    setIsPending(true);
    setError(null);
    try {
      await updateEmployee({
        id: employee.id,
        departmentId: String(form.get("departmentId") ?? ""),
        positionId: String(form.get("positionId") ?? ""),
        managerId: String(form.get("managerId") ?? "") || null,
        status: String(form.get("status") ?? ""),
        startDate: String(form.get("startDate") ?? ""),
        phone: String(form.get("phone") ?? "") || null,
      });
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Unable to update this employee.");
    } finally {
      setIsPending(false);
      setPendingForm(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (String(form.get("departmentId") ?? "") !== employee.departmentId) {
      setPendingForm(form);
      return;
    }
    await save(form);
  }

  return (
    <>
      <form className="admin-form" onSubmit={handleSubmit}>
      <label className="auth-field">Department<select defaultValue={employee.departmentId} name="departmentId">{departments.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="auth-field">Position<select defaultValue={employee.positionId} name="positionId">{positions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="auth-field">Manager<select defaultValue={employee.managerId ?? ""} name="managerId"><option value="">No manager</option>{managers.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="auth-field">Status<select defaultValue={employee.status} name="status"><option value="ACTIVE">Active</option><option value="ON_LEAVE">On leave</option><option value="UNASSIGNED">Awaiting assignment</option><option value="TERMINATED">Terminated</option></select></label>
      <label className="auth-field">Start date<input defaultValue={employee.startDate} name="startDate" type="date" /></label>
      <label className="auth-field">Phone<input defaultValue={employee.phone ?? ""} name="phone" type="tel" /></label>
      {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
      <button className="auth-submit" disabled={isPending} type="submit">{isPending ? "Saving..." : "Save changes"}</button>
      </form>
      {pendingForm ? (
        <div className="dpt-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !isPending) setPendingForm(null); }}>
          <section aria-labelledby="move-employee-title" aria-modal="true" className="dpt-modal move-confirm-modal" role="dialog">
            <div className="dpt-modal-head">
              <div>
                <p className="eyebrow">MOVE EMPLOYEE</p>
                <h2 id="move-employee-title">Move this employee?</h2>
                <p>
                  This will remove the employee from <strong>{departments.find((option) => option.id === employee.departmentId)?.label ?? "their current department"}</strong> and assign them to <strong>{departments.find((option) => option.id === String(pendingForm.get("departmentId") ?? ""))?.label ?? "the selected department"}</strong>.
                </p>
              </div>
              <button aria-label="Close confirmation" className="dpt-close" disabled={isPending} onClick={() => setPendingForm(null)} type="button">×</button>
            </div>
            <div className="dpt-form-actions">
              <button className="ds-btn ds-btn-ghost" disabled={isPending} onClick={() => setPendingForm(null)} type="button">Keep current department</button>
              <button className="ds-btn ds-btn-primary" disabled={isPending} onClick={() => void save(pendingForm)} type="button">{isPending ? "Moving..." : "Confirm move"}</button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

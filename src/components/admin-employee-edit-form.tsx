"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { updateEmployee } from "@/app/actions/employees";

type Option = { id: string; label: string };

type EmployeeEditFormProps = {
  employee: {
    id: string;
    status: "ACTIVE" | "ON_LEAVE" | "TERMINATED";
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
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
    }
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      <label className="auth-field">Department<select defaultValue={employee.departmentId} name="departmentId">{departments.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="auth-field">Position<select defaultValue={employee.positionId} name="positionId">{positions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="auth-field">Manager<select defaultValue={employee.managerId ?? ""} name="managerId"><option value="">No manager</option>{managers.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <label className="auth-field">Status<select defaultValue={employee.status} name="status"><option value="ACTIVE">Active</option><option value="ON_LEAVE">On leave</option><option value="TERMINATED">Terminated</option></select></label>
      <label className="auth-field">Start date<input defaultValue={employee.startDate} name="startDate" type="date" /></label>
      <label className="auth-field">Phone<input defaultValue={employee.phone ?? ""} name="phone" type="tel" /></label>
      {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
      <button className="auth-submit" disabled={isPending} type="submit">{isPending ? "Saving..." : "Save changes"}</button>
    </form>
  );
}

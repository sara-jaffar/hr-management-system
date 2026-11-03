"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addEmployeeToDepartment } from "@/app/actions/departments";

type Option = { id: string; label: string };

type Props = {
  departmentId: string;
  employees: Option[];
  positions: Option[];
};

export function DepartmentEmployeeAssignment({ departmentId, employees, positions }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setPending(true);
    setError(null);
    try {
      await addEmployeeToDepartment({
        departmentId,
        employeeId: String(formData.get("employeeId") ?? ""),
        positionId: String(formData.get("positionId") ?? ""),
      });
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to add employee.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={submit} className="department-employee-assignment">
      <label className="auth-field">
        Existing employee
        <select defaultValue="" disabled={pending || employees.length === 0} name="employeeId" required>
          <option value="">{employees.length ? "Select an employee" : "No unassigned employees"}</option>
          {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.label}</option>)}
        </select>
      </label>
      <label className="auth-field">
        Position
        <select defaultValue="" disabled={pending || positions.length === 0} name="positionId" required>
          <option value="">{positions.length ? "Select a position" : "No positions available"}</option>
          {positions.map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}
        </select>
      </label>
      <button className="secondary-button" disabled={pending || employees.length === 0 || positions.length === 0} type="submit">
        {pending ? "Adding..." : "Add existing employee"}
      </button>
      {error ? <p className="auth-form-error" role="alert">{error}</p> : null}
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { addEmployeeToDepartment } from "@/app/actions/departments";

type EmployeeOption = { id: string; name: string; email: string; role: "EMPLOYEE" | "MANAGER" | "HR_ADMIN" | "SUPER_ADMIN"; currentDepartmentName: string };
type PositionOption = { id: string; label: string };

type Props = {
  departmentId: string;
  employees: EmployeeOption[];
  positions: PositionOption[];
};

export function DepartmentEmployeeAssignment({ departmentId, employees, positions }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"ALL" | EmployeeOption["role"]>("ALL");
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [pendingMove, setPendingMove] = useState<{ employee: EmployeeOption; positionId: string } | null>(null);

  const filteredEmployees = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return employees.filter((employee) => {
      const matchesRole = role === "ALL" || employee.role === role;
      const matchesQuery =
        !normalizedQuery ||
        employee.name.toLowerCase().includes(normalizedQuery) ||
        employee.email.toLowerCase().includes(normalizedQuery);
      return matchesRole && matchesQuery;
    });
  }, [employees, query, role]);

  async function assign(positionId: string, employee: EmployeeOption) {
    setPending(true);
    setError(null);
    try {
      await addEmployeeToDepartment({
        departmentId,
        employeeId: employee.id,
        positionId,
      });
      setOpen(false);
      setSelectedEmployee("");
      setPendingMove(null);
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to add employee.");
    } finally {
      setPending(false);
    }
  }

  async function submit(formData: FormData) {
    const employee = employees.find((item) => item.id === selectedEmployee);
    const positionId = String(formData.get("positionId") ?? "");
    if (!employee || !positionId) return;
    setError(null);
    setPendingMove({ employee, positionId });
  }

  return (
    <>
      <button className="secondary-button" disabled={employees.length === 0 || positions.length === 0} onClick={() => setOpen(true)} type="button">
        + Add employee
      </button>
      {open ? (
        <div className="dpt-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setOpen(false); }}>
          <section aria-labelledby="add-employee-title" aria-modal="true" className="dpt-modal add-employee-modal" role="dialog">
            <div className="dpt-modal-head"><div><h2 id="add-employee-title">Add existing employee</h2><p>Select an employee already in the system and assign a department position.</p></div><button aria-label="Close" className="dpt-close" onClick={() => setOpen(false)} type="button">×</button></div>
            <div className="add-employee-filters">
              <input aria-label="Search employees" className="ds-input" onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or email" value={query} />
              <select aria-label="Filter by role" className="ds-select" onChange={(event) => setRole(event.target.value as typeof role)} value={role}><option value="ALL">All roles</option><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="HR_ADMIN">HR administrator</option></select>
            </div>
            <div className="employee-picker-list">
              {filteredEmployees.map((employee) => <button className={`employee-picker-option${selectedEmployee === employee.id ? " selected" : ""}`} key={employee.id} onClick={() => setSelectedEmployee(employee.id)} type="button"><span className="employee-detail-avatar">{employee.name.slice(0, 1).toUpperCase()}</span><span><strong>{employee.name}</strong><small>{employee.email}</small></span><span className={`employee-role-badge ${employee.role === "MANAGER" ? "manager" : ""}`}>{employee.role === "MANAGER" ? "Manager" : employee.role === "HR_ADMIN" ? "HR administrator" : "Employee"}</span></button>)}
              {!filteredEmployees.length ? <p className="empty-team-card">No employees match your search.</p> : null}
            </div>
            <form action={submit} className="dpt-form">
              <label className="ds-field"><span>Position</span><select defaultValue="" disabled={pending} name="positionId" required><option value="">Select a position</option>{positions.map((position) => <option key={position.id} value={position.id}>{position.label}</option>)}</select></label>
              {error ? <p className="dpt-error" role="alert">{error}</p> : null}
              <div className="dpt-form-actions"><button className="ds-btn ds-btn-ghost" onClick={() => setOpen(false)} type="button">Cancel</button><button className="ds-btn ds-btn-primary" disabled={pending || !selectedEmployee} type="submit">{pending ? "Adding..." : "Add employee"}</button></div>
            </form>
            {pendingMove ? (
              <div className="dpt-overlay dpt-nested-overlay">
                <section aria-labelledby="confirm-department-move-title" aria-modal="true" className="dpt-modal move-confirm-modal" role="dialog">
                  <div className="dpt-modal-head">
                    <div>
                      <p className="eyebrow">MOVE EMPLOYEE</p>
                      <h2 id="confirm-department-move-title">Move {pendingMove.employee.name}?</h2>
                      <p>This will remove them from <strong>{pendingMove.employee.currentDepartmentName}</strong> and assign them to <strong>this department</strong>.</p>
                    </div>
                    <button aria-label="Close confirmation" className="dpt-close" disabled={pending} onClick={() => setPendingMove(null)} type="button">×</button>
                  </div>
                  <div className="dpt-form-actions">
                    <button className="ds-btn ds-btn-ghost" disabled={pending} onClick={() => setPendingMove(null)} type="button">Cancel</button>
                    <button className="ds-btn ds-btn-primary" disabled={pending} onClick={() => void assign(pendingMove.positionId, pendingMove.employee)} type="button">{pending ? "Moving..." : "Confirm move"}</button>
                  </div>
                </section>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </>
  );
}

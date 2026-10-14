"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent, SyntheticEvent } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  Eye,
  Plus,
  Search,
  Trash2,
  Users,
  X,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { useEmployees } from "@/hooks/use-employees";
import {
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
} from "@/lib/employees";
import type { Employee, EmployeeStatus, EmploymentType } from "@/lib/employees";

type EmployeeFormValues = Omit<Employee, "id">;
type DialogMode = "create" | "edit" | "view";

const EMPTY_FORM: EmployeeFormValues = {
  name: "",
  email: "",
  role: "",
  department: "",
  employmentType: "Full-time",
  status: "Active",
  startDate: "",
  phone: "",
};

function formatDate(date: string): string {
  if (!date) return "—";
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function EmployeeDialog({
  employee,
  mode,
  employees,
  onClose,
  onSave,
}: {
  employee?: Employee;
  mode: DialogMode;
  employees: Employee[];
  onClose: () => void;
  onSave: (values: EmployeeFormValues) => string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<EmployeeFormValues>(
    employee
      ? {
          name: employee.name,
          email: employee.email,
          role: employee.role,
          department: employee.department,
          employmentType: employee.employmentType,
          status: employee.status,
          startDate: employee.startDate,
          phone: employee.phone,
        }
      : EMPTY_FORM,
  );
  const [formError, setFormError] = useState("");
  const readOnly = mode === "view";
  const title =
    mode === "create" ? "Add employee" : mode === "edit" ? "Edit employee" : "Employee details";

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, []);

  function updateField<K extends keyof EmployeeFormValues>(
    field: K,
    value: EmployeeFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = {
      ...values,
      name: values.name.trim(),
      email: values.email.trim().toLowerCase(),
      role: values.role.trim(),
      department: values.department.trim(),
      phone: values.phone.trim(),
    };

    const duplicate = employees.some(
      (record) =>
        record.id !== employee?.id &&
        record.email.toLowerCase() === normalized.email,
    );
    if (duplicate) {
      setFormError("An employee with this email address already exists.");
      return;
    }

    const saveError = onSave(normalized);
    if (saveError) {
      setFormError(saveError);
      return;
    }
    onClose();
  }

  function handleClose(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onClose();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="employee-dialog"
      onCancel={handleCancel}
      onClick={handleClose}
      onKeyDown={handleKeyDown}
      aria-labelledby="employee-dialog-title"
    >
      <form className="employee-dialog-card" onSubmit={handleSubmit}>
        <div className="employee-dialog-heading">
          <div>
            <h2 id="employee-dialog-title">{title}</h2>
            <p>
              {readOnly
                ? "Employee information"
                : mode === "create"
                  ? "Add a new person to your directory."
                  : "Update this employee's directory details."}
            </p>
          </div>
          <button className="icon-button" aria-label="Close" onClick={onClose} type="button">
            <X size={18} />
          </button>
        </div>

        {readOnly ? (
          <dl className="employee-detail-grid">
            <div><dt>Full name</dt><dd>{employee?.name}</dd></div>
            <div><dt>Email</dt><dd>{employee?.email}</dd></div>
            <div><dt>Job title</dt><dd>{employee?.role}</dd></div>
            <div><dt>Department</dt><dd>{employee?.department}</dd></div>
            <div><dt>Employment type</dt><dd>{employee?.employmentType}</dd></div>
            <div><dt>Status</dt><dd>{employee?.status}</dd></div>
            <div><dt>Start date</dt><dd>{formatDate(employee?.startDate ?? "")}</dd></div>
            <div><dt>Phone</dt><dd>{employee?.phone || "Not provided"}</dd></div>
          </dl>
        ) : (
          <>
            <div className="employee-form-grid">
              <label className="form-field">
                <span>Full name <b>*</b></span>
                <input
                  autoComplete="name"
                  maxLength={100}
                  onChange={(event) => updateField("name", event.target.value)}
                  required
                  value={values.name}
                />
              </label>
              <label className="form-field">
                <span>Work email <b>*</b></span>
                <input
                  autoComplete="email"
                  maxLength={254}
                  onChange={(event) => updateField("email", event.target.value)}
                  required
                  type="email"
                  value={values.email}
                />
              </label>
              <label className="form-field">
                <span>Job title <b>*</b></span>
                <input
                  maxLength={100}
                  onChange={(event) => updateField("role", event.target.value)}
                  required
                  value={values.role}
                />
              </label>
              <label className="form-field">
                <span>Department <b>*</b></span>
                <input
                  maxLength={80}
                  onChange={(event) => updateField("department", event.target.value)}
                  required
                  value={values.department}
                />
              </label>
              <label className="form-field">
                <span>Employment type</span>
                <select
                  onChange={(event) => updateField("employmentType", event.target.value as EmploymentType)}
                  value={values.employmentType}
                >
                  {EMPLOYMENT_TYPES.map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Employee status</span>
                <select
                  onChange={(event) => updateField("status", event.target.value as EmployeeStatus)}
                  value={values.status}
                >
                  {EMPLOYEE_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Start date <b>*</b></span>
                <input
                  onChange={(event) => updateField("startDate", event.target.value)}
                  required
                  type="date"
                  value={values.startDate}
                />
              </label>
              <label className="form-field">
                <span>Phone <small>Optional</small></span>
                <input
                  autoComplete="tel"
                  maxLength={30}
                  onChange={(event) => updateField("phone", event.target.value)}
                  type="tel"
                  value={values.phone}
                />
              </label>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
          </>
        )}

        <div className="employee-dialog-actions">
          <button className="secondary-button" onClick={onClose} type="button">
            {readOnly ? "Close" : "Cancel"}
          </button>
          {!readOnly && (
            <button className="primary-button" type="submit">
              {mode === "create" ? "Add employee" : "Save changes"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

export default function EmployeesPage() {
  const { employees, isLoading, error, save, reset } = useEmployees();
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All departments");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [dialog, setDialog] = useState<{ mode: DialogMode; employee?: Employee } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const element = deleteDialogRef.current;
    if (!deleteTarget || !element) return;
    element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, [deleteTarget]);

  const departments = useMemo(
    () => [...new Set(employees.map((employee) => employee.department))].sort(),
    [employees],
  );
  const filteredEmployees = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return employees.filter((employee) => {
      const matchesQuery = [
        employee.name,
        employee.email,
        employee.role,
        employee.department,
      ].some((value) => value.toLowerCase().includes(normalizedQuery));
      const matchesDepartment =
        departmentFilter === "All departments" ||
        employee.department === departmentFilter;
      const matchesStatus =
        statusFilter === "All statuses" || employee.status === statusFilter;
      return matchesQuery && matchesDepartment && matchesStatus;
    });
  }, [departmentFilter, employees, query, statusFilter]);

  function saveEmployee(values: EmployeeFormValues, employee?: Employee): string | null {
    const record: Employee = {
      ...values,
      id: employee?.id ?? crypto.randomUUID(),
    };
    const nextEmployees = employee
      ? employees.map((current) => current.id === employee.id ? record : current)
      : [record, ...employees];
    return save(nextEmployees)
      ? null
      : "The employee could not be saved. Check browser storage and try again.";
  }

  function deleteEmployee() {
    if (!deleteTarget) return;
    if (save(employees.filter((employee) => employee.id !== deleteTarget.id))) {
      setDeleteTarget(null);
      setActionError("");
    } else {
      setActionError("The employee could not be deleted. Check browser storage and try again.");
    }
  }

  const activeCount = employees.filter((employee) => employee.status === "Active").length;
  const onLeaveCount = employees.filter((employee) => employee.status === "On leave").length;

  return (
    <main className="app-shell">
      <AppSidebar activePage="employees" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Employees</strong>
          </div>
          <div className="topbar-actions">
            <span className="topbar-avatar">SC</span>
          </div>
        </header>

        <div className="page-content employee-page-content">
          <div className="employee-page-heading">
            <div>
              <p className="eyebrow">PEOPLE OPERATIONS</p>
              <h1>Employees</h1>
              <p className="page-subtitle">Manage your people and their directory information.</p>
            </div>
            <button className="primary-button" onClick={() => setDialog({ mode: "create" })} type="button">
              <Plus size={16} /> Add employee
            </button>
          </div>

          <section className="employee-summary" aria-label="Employee summary">
            <article className="employee-summary-card">
              <span className="employee-summary-icon purple"><Users size={17} /></span>
              <span><small>Total employees</small><strong>{employees.length}</strong></span>
            </article>
            <article className="employee-summary-card">
              <span className="employee-summary-icon green"><BriefcaseBusiness size={17} /></span>
              <span><small>Active</small><strong>{activeCount}</strong></span>
            </article>
            <article className="employee-summary-card">
              <span className="employee-summary-icon amber"><CalendarDays size={17} /></span>
              <span><small>On leave</small><strong>{onLeaveCount}</strong></span>
            </article>
            <article className="employee-summary-card">
              <span className="employee-summary-icon blue"><Clock3 size={17} /></span>
              <span><small>Departments</small><strong>{departments.length}</strong></span>
            </article>
          </section>

          <section className="panel employee-directory-panel" aria-label="Employee directory">
            <div className="directory-toolbar">
              <div>
                <h2>Employee directory</h2>
                <p>View and manage your employee records.</p>
              </div>
              <div className="directory-filters">
                <label className="directory-search">
                  <Search size={16} />
                  <input
                    aria-label="Search employees"
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search employees"
                    type="search"
                    value={query}
                  />
                </label>
                <select
                  aria-label="Filter by department"
                  onChange={(event) => setDepartmentFilter(event.target.value)}
                  value={departmentFilter}
                >
                  <option>All departments</option>
                  {departments.map((department) => <option key={department}>{department}</option>)}
                </select>
                <select
                  aria-label="Filter by status"
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option>All statuses</option>
                  {EMPLOYEE_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
              </div>
            </div>

            {error && (
              <div className="directory-error" role="alert">
                <span>{error}</span>
                <button className="secondary-button" onClick={reset} type="button">Restore sample directory</button>
              </div>
            )}
            {actionError && <p className="directory-action-error" role="alert">{actionError}</p>}

            <div className="table-wrap">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>EMPLOYEE</th>
                    <th>JOB TITLE</th>
                    <th>DEPARTMENT</th>
                    <th>TYPE</th>
                    <th>STATUS</th>
                    <th>START DATE</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr><td className="empty-state" colSpan={7}>Loading employee directory…</td></tr>
                  ) : filteredEmployees.length ? (
                    filteredEmployees.map((employee) => (
                      <tr key={employee.id}>
                        <td>
                          <div className="employee-cell">
                            <span className={`employee-avatar ${["peach", "lavender", "mint", "blue", "rose"][employee.name.charCodeAt(0) % 5]}`}>
                              {employee.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                            </span>
                            <span className="employee-info">
                              <strong>{employee.name}</strong>
                              <small>{employee.email}</small>
                            </span>
                          </div>
                        </td>
                        <td>{employee.role}</td>
                        <td><span className="department-pill">{employee.department}</span></td>
                        <td>{employee.employmentType}</td>
                        <td>
                          <span className={`status-pill ${employee.status === "Active" ? "status-full" : employee.status === "On leave" ? "status-part" : "status-inactive"}`}>
                            <i />{employee.status}
                          </span>
                        </td>
                        <td>{formatDate(employee.startDate)}</td>
                        <td>
                          <div className="row-actions">
                            <button aria-label={`View ${employee.name}`} onClick={() => setDialog({ mode: "view", employee })} type="button"><Eye size={15} /></button>
                            <button aria-label={`Edit ${employee.name}`} onClick={() => setDialog({ mode: "edit", employee })} type="button"><Pencil size={15} /></button>
                            <button aria-label={`Delete ${employee.name}`} onClick={() => { setDeleteTarget(employee); setActionError(""); }} type="button"><Trash2 size={15} /></button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="empty-state" colSpan={7}>
                        {employees.length
                          ? "No employees match these search and filter options."
                          : "No employee records yet. Add an employee to get started."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>Showing <strong>{filteredEmployees.length}</strong> of {employees.length} employees</span>
              <Link href="/">Back to overview <ArrowRight size={14} /></Link>
            </div>
          </section>

          <footer className="page-footer">
            <span>© 2026 Peoplewise, Inc.</span>
            <span>Changes are saved in this browser.</span>
          </footer>
        </div>
      </section>

      {dialog && (
        <EmployeeDialog
          key={`${dialog.mode}-${dialog.employee?.id ?? "new"}`}
          employee={dialog.employee}
          employees={employees}
          mode={dialog.mode}
          onClose={() => setDialog(null)}
          onSave={(values) => saveEmployee(values, dialog.employee)}
        />
      )}

      {deleteTarget && (
        <dialog
          ref={deleteDialogRef}
          className="employee-dialog"
          onCancel={(event) => {
            event.preventDefault();
            setDeleteTarget(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setDeleteTarget(null);
            }
          }}
        >
          <div className="employee-dialog-card delete-dialog">
            <div className="delete-icon"><Trash2 size={19} /></div>
            <h2>Delete employee?</h2>
            <p>
              This will permanently remove <strong>{deleteTarget.name}</strong> from the directory.
              This action cannot be undone.
            </p>
            {actionError && <p className="form-error" role="alert">{actionError}</p>}
            <div className="employee-dialog-actions">
              <button className="secondary-button" onClick={() => setDeleteTarget(null)} type="button">Cancel</button>
              <button className="danger-button" onClick={deleteEmployee} type="button">Delete employee</button>
            </div>
          </div>
        </dialog>
      )}
    </main>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent, SyntheticEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CircleDollarSign,
  FileText,
  LockKeyhole,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { useEmployees } from "@/hooks/use-employees";
import { useLocalDate } from "@/hooks/use-local-date";
import { usePayroll } from "@/hooks/use-payroll";
import {
  formatMoney,
  parseMoneyToCents,
  PAYROLL_STATUSES,
} from "@/lib/payroll";
import type { PayrollRecord, PayrollStatus } from "@/lib/payroll";

function formatPeriod(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return "Select a month";
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "long", year: "numeric" })
    .format(new Date(year, month - 1, 1));
}

function displayDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

function PayrollDialog({
  employeeName,
  record,
  onClose,
  onSave,
}: {
  employeeName: string;
  record?: PayrollRecord;
  onClose: () => void;
  onSave: (record: Omit<PayrollRecord, "status">) => string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [basePay, setBasePay] = useState(displayDollars(record?.basePayCents ?? 0));
  const [bonus, setBonus] = useState(displayDollars(record?.bonusCents ?? 0));
  const [deductions, setDeductions] = useState(displayDollars(record?.deductionsCents ?? 0));
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const basePayCents = parseMoneyToCents(basePay);
    const bonusCents = parseMoneyToCents(bonus);
    const deductionsCents = parseMoneyToCents(deductions);
    if (basePayCents === null || bonusCents === null || deductionsCents === null) {
      setError("Enter valid non-negative amounts no greater than $10,000,000.");
      return;
    }
    if (deductionsCents > basePayCents + bonusCents) {
      setError("Deductions cannot exceed base pay plus bonus.");
      return;
    }
    const saveError = onSave({
      employeeId: record?.employeeId ?? "",
      period: record?.period ?? "",
      basePayCents,
      bonusCents,
      deductionsCents,
    });
    if (saveError) {
      setError(saveError);
      return;
    }
    onClose();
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
    <dialog ref={dialogRef} className="employee-dialog" onCancel={handleCancel} onKeyDown={handleKeyDown} aria-labelledby="payroll-dialog-title">
      <form className="employee-dialog-card" onSubmit={handleSubmit}>
        <div className="employee-dialog-heading">
          <div>
            <h2 id="payroll-dialog-title">Pay details</h2>
            <p>{employeeName} · {record ? formatPeriod(record.period) : "New payroll row"}</p>
          </div>
          <button className="icon-button" aria-label="Close" onClick={onClose} type="button">×</button>
        </div>
        <div className="payroll-form-grid">
          <label className="form-field">
            <span>Base pay <b>*</b><small>Monthly gross pay</small></span>
            <span className="money-field"><span>$</span><input min="0" onChange={(event) => setBasePay(event.target.value)} required step="0.01" type="number" value={basePay} /></span>
          </label>
          <label className="form-field">
            <span>Bonus <small>Optional</small></span>
            <span className="money-field"><span>$</span><input min="0" onChange={(event) => setBonus(event.target.value)} step="0.01" type="number" value={bonus} /></span>
          </label>
          <label className="form-field">
            <span>Deductions <small>Optional</small></span>
            <span className="money-field"><span>$</span><input min="0" onChange={(event) => setDeductions(event.target.value)} step="0.01" type="number" value={deductions} /></span>
          </label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="payroll-calc-note">
          <CircleDollarSign size={15} />
          Net amount is calculated as base pay + bonus − deductions.
        </div>
        <div className="employee-dialog-actions">
          <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" type="submit">Save pay details</button>
        </div>
      </form>
    </dialog>
  );
}

export default function PayrollPage() {
  const { employees, isLoading: employeesLoading } = useEmployees();
  const { records, isLoading: payrollLoading, error, save } = usePayroll();
  const today = useLocalDate();
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const period = selectedPeriod || today.slice(0, 7);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const eligibleEmployees = useMemo(
    () => employees.filter((employee) => employee.status !== "Inactive"),
    [employees],
  );
  const recordsForPeriod = useMemo(
    () => new Map(records.filter((record) => record.period === period).map((record) => [record.employeeId, record])),
    [period, records],
  );
  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return eligibleEmployees
      .filter((employee) => [employee.name, employee.email, employee.department, employee.role]
        .some((value) => value.toLowerCase().includes(normalizedQuery)))
      .map((employee) => ({ employee, record: recordsForPeriod.get(employee.id) }))
      .filter(({ record }) => (
        statusFilter === "All statuses" ||
        record?.status === statusFilter ||
        (statusFilter === "Not set up" && !record)
      ));
  }, [eligibleEmployees, query, recordsForPeriod, statusFilter]);

  const savedRows = [...recordsForPeriod.values()];
  const netOf = (record: PayrollRecord) => record.basePayCents + record.bonusCents - record.deductionsCents;
  const grossTotal = savedRows.reduce((sum, record) => sum + record.basePayCents + record.bonusCents, 0);
  const deductionTotal = savedRows.reduce((sum, record) => sum + record.deductionsCents, 0);
  const netTotal = savedRows.reduce((sum, record) => sum + netOf(record), 0);
  const missingEmployees = eligibleEmployees.filter((employee) => !recordsForPeriod.has(employee.id));
  const editingEmployee = employees.find((employee) => employee.id === editingEmployeeId);
  const editingRecord = editingEmployeeId ? recordsForPeriod.get(editingEmployeeId) : undefined;

  function createDraftRows() {
    const additions: PayrollRecord[] = missingEmployees.map((employee) => ({
      employeeId: employee.id,
      period,
      basePayCents: 0,
      bonusCents: 0,
      deductionsCents: 0,
      status: "Draft",
    }));
    if (!save([...records, ...additions])) {
      setActionError("The draft payroll could not be created. Check browser storage and try again.");
      return;
    }
    setActionError("");
  }

  function savePayDetails(values: Omit<PayrollRecord, "status">): string | null {
    if (!editingEmployeeId) return "Select an employee before saving pay details.";
    const employeeRecord = recordsForPeriod.get(editingEmployeeId);
    const updated: PayrollRecord = {
      ...values,
      employeeId: editingEmployeeId,
      period,
      status: employeeRecord?.status === "Paid" ? "Paid" : "Draft",
    };
    const nextRecords = records.filter(
      (record) => !(record.employeeId === editingEmployeeId && record.period === period),
    );
    return save([...nextRecords, updated])
      ? null
      : "Pay details could not be saved. Check browser storage and try again.";
  }

  function updateStatus(employeeId: string, status: PayrollStatus) {
    const record = recordsForPeriod.get(employeeId);
    if (!record) return;
    if (record.status === "Paid") {
      setActionError("A payroll row marked paid cannot be changed.");
      return;
    }
    const nextRecords = records.map((item) =>
      item.employeeId === employeeId && item.period === period
        ? { ...item, status }
        : item,
    );
    if (!save(nextRecords)) {
      setActionError("Payroll status could not be updated. Check browser storage and try again.");
      return;
    }
    setActionError("");
  }

  function removeDraft(employeeName: string, employeeId: string) {
    const record = recordsForPeriod.get(employeeId);
    if (!record || record.status !== "Draft") return;
    if (!window.confirm(`Remove ${employeeName}'s draft payroll row for ${formatPeriod(period)}?`)) return;
    const nextRecords = records.filter(
      (item) => !(item.employeeId === employeeId && item.period === period),
    );
    if (!save(nextRecords)) {
      setActionError("The draft row could not be removed. Check browser storage and try again.");
      return;
    }
    setActionError("");
  }

  function confirmMarkPaid(employeeName: string, employeeId: string) {
    if (window.confirm(`Mark ${employeeName}'s ${formatPeriod(period)} record as paid? This only updates the demo register. It does not transfer money.`)) {
      updateStatus(employeeId, "Paid");
    }
  }

  const draftCount = savedRows.filter((record) => record.status === "Draft").length;
  const approvedCount = savedRows.filter((record) => record.status === "Approved").length;
  const paidCount = savedRows.filter((record) => record.status === "Paid").length;

  return (
    <main className="app-shell">
      <AppSidebar activePage="payroll" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Payroll</strong>
          </div>
          <div className="topbar-actions"><span className="topbar-avatar">SC</span></div>
        </header>

        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">PEOPLE OPERATIONS</p>
              <h1>Payroll</h1>
              <p className="page-subtitle">Review monthly pay details and track the payroll workflow.</p>
            </div>
            <div className="workflow-heading-actions">
              <label className="date-field">
                <FileText size={15} />
                <input aria-label="Payroll period" onChange={(event) => {
                  if (event.target.value) setSelectedPeriod(event.target.value);
                }} type="month" value={period} />
              </label>
              <button className="primary-button" disabled={!missingEmployees.length} onClick={createDraftRows} type="button">
                <Plus size={15} /> {recordsForPeriod.size ? "Add missing employees" : "Create draft run"}
              </button>
            </div>
          </div>

          <div className="payroll-warning">
            <ShieldAlert size={17} />
            <p><strong>Prototype only.</strong> Amounts are stored in this browser. No tax, benefits, compliance, or payment processing is performed. Never enter real payroll data.</p>
          </div>
          {(error || actionError) && <div className="directory-error" role="alert">{error || actionError}</div>}

          <section className="payroll-metrics" aria-label="Payroll totals">
            <article className="payroll-metric payroll-metric-total">
              <span className="payroll-metric-icon"><Wallet size={17} /></span>
              <span className="payroll-metric-copy"><small>Net payroll · {formatPeriod(period)}</small><strong>{formatMoney(netTotal)}</strong><em>For {savedRows.length} people</em></span>
            </article>
            <article className="payroll-metric">
              <span><small>Gross pay</small><strong>{formatMoney(grossTotal)}</strong></span>
              <span className="payroll-metric-icon muted"><CircleDollarSign size={17} /></span>
            </article>
            <article className="payroll-metric">
              <span><small>Deductions</small><strong>{formatMoney(deductionTotal)}</strong></span>
              <span className="payroll-metric-icon muted"><ShieldAlert size={17} /></span>
            </article>
            <article className="payroll-metric status-count-metric">
              <small>Run status</small>
              <div><span className="payroll-count draft-count">{draftCount} draft</span><span className="payroll-count approved-count">{approvedCount} approved</span><span className="payroll-count paid-count">{paidCount} paid</span></div>
            </article>
          </section>

          <section className="panel workflow-table-panel" aria-label="Payroll register">
            <div className="workflow-table-toolbar">
              <div>
                <h2>Payroll register</h2>
                <p>{formatPeriod(period)} <span>·</span> {savedRows.length} of {eligibleEmployees.length} employee records</p>
              </div>
              <div className="directory-filters">
                <label className="directory-search">
                  <Search size={16} />
                  <input aria-label="Search payroll" onChange={(event) => setQuery(event.target.value)} placeholder="Find a person" type="search" value={query} />
                </label>
                <select aria-label="Filter payroll by status" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
                  <option>All statuses</option>
                  {PAYROLL_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  <option>Not set up</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table className="workflow-table payroll-table">
                <thead>
                  <tr>
                    <th>EMPLOYEE</th>
                    <th>BASE PAY</th>
                    <th>BONUS</th>
                    <th>DEDUCTIONS</th>
                    <th>NET PAY</th>
                    <th>STATUS</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {employeesLoading || payrollLoading || !period ? (
                    <tr><td className="empty-state" colSpan={7}>Loading payroll register…</td></tr>
                  ) : rows.length ? rows.map(({ employee, record }) => (
                    <tr key={employee.id}>
                      <td>
                        <div className="employee-cell">
                          <span className="employee-avatar mint">
                            {employee.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                          </span>
                          <span className="employee-info"><strong>{employee.name}</strong><small>{employee.department} · {employee.employmentType}</small></span>
                        </div>
                      </td>
                      {record ? (
                        <>
                          <td>{formatMoney(record.basePayCents)}</td>
                          <td>{formatMoney(record.bonusCents)}</td>
                          <td>{formatMoney(record.deductionsCents)}</td>
                          <td className="net-pay-cell">{formatMoney(netOf(record))}</td>
                          <td><span className={`status-pill payroll-status-${record.status.toLowerCase()}`}><i />{record.status}</span></td>
                          <td>
                            <div className="payroll-row-actions">
                              {record.status !== "Paid" && <button aria-label={`Edit pay details for ${employee.name}`} onClick={() => setEditingEmployeeId(employee.id)} type="button"><Pencil size={14} /></button>}
                              {record.status === "Draft" && <button className="table-action-link" onClick={() => updateStatus(employee.id, "Approved")} type="button">Approve</button>}
                              {record.status === "Approved" && <button className="table-action-link" onClick={() => confirmMarkPaid(employee.name, employee.id)} type="button">Mark paid</button>}
                              {record.status === "Draft" && <button aria-label={`Remove draft for ${employee.name}`} onClick={() => removeDraft(employee.name, employee.id)} type="button"><Trash2 size={14} /></button>}
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="not-set-up" colSpan={4}>Not set up</td>
                          <td><span className="status-pill status-inactive"><i />Not set up</span></td>
                          <td><button className="row-edit-link" onClick={() => setEditingEmployeeId(employee.id)} type="button">Add pay details</button></td>
                        </>
                      )}
                    </tr>
                  )) : (
                    <tr><td className="empty-state" colSpan={7}>No payroll rows match your search and filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>Showing <strong>{rows.length}</strong> of {eligibleEmployees.length} employees</span>
              <span className="register-saved"><LockKeyhole size={13} /> Local demo records only</span>
            </div>
          </section>

          <div className="workflow-bottom-note">
            <Users size={15} />
            <span>Keep payroll people records up to date.</span>
            <Link href="/employees">Manage employees <ArrowRight size={14} /></Link>
          </div>
        </div>
      </section>

      {editingEmployee && (
        <PayrollDialog
          key={`${period}-${editingEmployee.id}`}
          employeeName={editingEmployee.name}
          onClose={() => setEditingEmployeeId(null)}
          onSave={savePayDetails}
          record={editingRecord ?? {
            employeeId: editingEmployee.id,
            period,
            basePayCents: 0,
            bonusCents: 0,
            deductionsCents: 0,
            status: "Draft",
          }}
        />
      )}
    </main>
  );
}

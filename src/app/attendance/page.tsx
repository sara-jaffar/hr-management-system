"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  Download,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { useAttendance } from "@/hooks/use-attendance";
import { useEmployees } from "@/hooks/use-employees";
import { useLocalDate } from "@/hooks/use-local-date";
import { ATTENDANCE_STATUSES } from "@/lib/attendance";
import type { AttendanceRecord, AttendanceStatus } from "@/lib/attendance";

function formatSelectedDate(date: string): string {
  if (!date) return "";
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

export default function AttendancePage() {
  const { employees, isLoading: employeesLoading } = useEmployees();
  const { records, isLoading: attendanceLoading, error, save } = useAttendance();
  const today = useLocalDate();
  const [selectedDate, setSelectedDate] = useState("");
  const date = selectedDate || today;
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [actionError, setActionError] = useState("");

  const recordsForDate = useMemo(
    () => new Map(records.filter((record) => record.date === date).map((record) => [record.employeeId, record])),
    [date, records],
  );

  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return employees
      .filter((employee) => employee.status !== "Inactive")
      .map((employee) => ({
        employee,
        attendance: recordsForDate.get(employee.id),
        status: recordsForDate.get(employee.id)?.status ?? "Not recorded",
      }))
      .filter(({ employee, status }) => (
        [employee.name, employee.email, employee.role, employee.department]
          .some((value) => value.toLowerCase().includes(normalizedQuery)) &&
        (statusFilter === "All statuses" || status === statusFilter)
      ));
  }, [employees, query, recordsForDate, statusFilter]);

  const todaysRows = employees
    .filter((employee) => employee.status !== "Inactive")
    .map((employee) => recordsForDate.get(employee.id)?.status ?? "Not recorded");
  const presentCount = todaysRows.filter((status) => status === "Present" || status === "Late").length;
  const absentCount = todaysRows.filter((status) => status === "Absent").length;
  const leaveCount = todaysRows.filter((status) => status === "On leave").length;
  const unrecordedCount = todaysRows.filter((status) => status === "Not recorded").length;

  function updateRecord(
    employeeId: string,
    changes: Partial<Pick<AttendanceRecord, "status" | "checkIn" | "checkOut" | "note">>,
  ) {
    const current = recordsForDate.get(employeeId);
    const next: AttendanceRecord = {
      date,
      employeeId,
      status: current?.status ?? "Not recorded",
      checkIn: current?.checkIn ?? "",
      checkOut: current?.checkOut ?? "",
      note: current?.note ?? "",
      ...changes,
    };
    const nextRecords = records.filter(
      (record) => record.date !== date || record.employeeId !== employeeId,
    );
    if (next.status !== "Not recorded" || next.checkIn || next.checkOut || next.note) {
      nextRecords.push(next);
    }
    if (!save(nextRecords)) {
      setActionError("Attendance could not be saved. Check browser storage and try again.");
      return;
    }
    setActionError("");
  }

  function clearRecord(employeeName: string, employeeId: string) {
    if (!recordsForDate.has(employeeId)) return;
    if (!window.confirm(`Clear ${employeeName}'s attendance entry for ${formatSelectedDate(date)}?`)) return;
    if (!save(records.filter((record) => record.date !== date || record.employeeId !== employeeId))) {
      setActionError("The attendance entry could not be cleared. Check browser storage and try again.");
      return;
    }
    setActionError("");
  }

  function exportCsv() {
    const escapeCsv = (value: string) => {
      const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
      return `"${safeValue.replaceAll('"', '""')}"`;
    };
    const csv = [
      ["Date", "Employee", "Email", "Department", "Status", "Check in", "Check out", "Note"],
      ...rows.map(({ employee, attendance, status }) => [
        date,
        employee.name,
        employee.email,
        employee.department,
        status,
        attendance?.checkIn ?? "",
        attendance?.checkOut ?? "",
        attendance?.note ?? "",
      ]),
    ].map((row) => row.map((value) => escapeCsv(String(value))).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `attendance-${date}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="app-shell">
      <AppSidebar activePage="attendance" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Attendance</strong>
          </div>
          <div className="topbar-actions"><span className="topbar-avatar">SC</span></div>
        </header>

        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">PEOPLE OPERATIONS</p>
              <h1>Attendance</h1>
              <p className="page-subtitle">Daily attendance records for your active team.</p>
            </div>
            <div className="workflow-heading-actions">
              <label className="date-field">
                <CalendarDays size={15} />
                <input aria-label="Attendance date" onChange={(event) => {
                  if (event.target.value) setSelectedDate(event.target.value);
                }} type="date" value={date} />
              </label>
              <button className="secondary-button" onClick={exportCsv} type="button">
                <Download size={15} /> Export CSV
              </button>
            </div>
          </div>

          <div className="prototype-note">
            <span className="prototype-note-mark">i</span>
            <p><strong>Prototype attendance data.</strong> Records are entered manually and saved only in this browser.</p>
          </div>

          {(error || actionError) && (
            <div className="directory-error" role="alert">{error || actionError}</div>
          )}

          <section className="attendance-summary-grid" aria-label="Attendance summary">
            <article className="workflow-metric">
              <span>In register</span>
              <strong>{todaysRows.length}</strong>
              <small>Current team members</small>
            </article>
            <article className="workflow-metric">
              <span>Present</span>
              <strong>{presentCount}</strong>
              <small>Including late arrivals</small>
            </article>
            <article className="workflow-metric">
              <span>Absent</span>
              <strong>{absentCount}</strong>
              <small>Marked absent</small>
            </article>
            <article className="workflow-metric">
              <span>Unrecorded</span>
              <strong>{unrecordedCount}</strong>
              <small>{leaveCount} on leave</small>
            </article>
          </section>

          <section className="panel workflow-table-panel" aria-label="Daily attendance">
            <div className="workflow-table-toolbar">
              <div>
                <h2>Daily register</h2>
                <p>{formatSelectedDate(date)} <span>·</span> {todaysRows.length} team members</p>
              </div>
              <div className="directory-filters">
                <label className="directory-search">
                  <Search size={16} />
                  <input aria-label="Search attendance" onChange={(event) => setQuery(event.target.value)} placeholder="Find a person" type="search" value={query} />
                </label>
                <select aria-label="Filter by attendance status" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
                  <option>All statuses</option>
                  {ATTENDANCE_STATUSES.map((status) => <option key={status}>{status}</option>)}
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table className="workflow-table attendance-table">
                <thead>
                  <tr>
                    <th>EMPLOYEE</th>
                    <th>DEPARTMENT</th>
                    <th>STATUS</th>
                    <th>CHECK IN</th>
                    <th>CHECK OUT</th>
                    <th>NOTE</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {employeesLoading || attendanceLoading || !date ? (
                    <tr><td className="empty-state" colSpan={7}>Loading attendance register…</td></tr>
                  ) : rows.length ? rows.map(({ employee, attendance, status }) => (
                    <tr key={employee.id}>
                      <td>
                        <div className="employee-cell">
                          <span className="employee-avatar lavender">
                            {employee.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                          </span>
                          <span className="employee-info"><strong>{employee.name}</strong><small>{employee.role}</small></span>
                        </div>
                      </td>
                      <td>{employee.department}</td>
                      <td>
                        <select
                          aria-label={`Attendance status for ${employee.name}`}
                          className={`attendance-status-select attendance-${status.toLowerCase().replaceAll(" ", "-")}`}
                          onChange={(event) => updateRecord(employee.id, { status: event.target.value as AttendanceStatus })}
                          value={status}
                        >
                          {ATTENDANCE_STATUSES.map((option) => <option key={option}>{option}</option>)}
                        </select>
                      </td>
                      <td>
                        <label className="time-input">
                          <Clock3 size={13} />
                          <input
                            aria-label={`Check in time for ${employee.name}`}
                            disabled={status === "Not recorded" || status === "Absent" || status === "On leave"}
                            onChange={(event) => updateRecord(employee.id, { checkIn: event.target.value })}
                            type="time"
                            value={attendance?.checkIn ?? ""}
                          />
                        </label>
                      </td>
                      <td>
                        <label className="time-input">
                          <Clock3 size={13} />
                          <input
                            aria-label={`Check out time for ${employee.name}`}
                            disabled={status === "Not recorded" || status === "Absent" || status === "On leave"}
                            onChange={(event) => updateRecord(employee.id, { checkOut: event.target.value })}
                            type="time"
                            value={attendance?.checkOut ?? ""}
                          />
                        </label>
                      </td>
                      <td>
                        <input
                          aria-label={`Note for ${employee.name}`}
                          className="attendance-note-input"
                          maxLength={120}
                          onChange={(event) => updateRecord(employee.id, { note: event.target.value })}
                          placeholder="Add note"
                          value={attendance?.note ?? ""}
                        />
                      </td>
                      <td>
                        {attendance && (
                          <button
                            aria-label={`Clear attendance for ${employee.name}`}
                            className="clear-attendance-button"
                            onClick={() => clearRecord(employee.name, employee.id)}
                            type="button"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )) : (
                    <tr><td className="empty-state" colSpan={7}>No records match your search and filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>Showing <strong>{rows.length}</strong> of {todaysRows.length} team members</span>
              <span className="register-saved"><Check size={13} /> Saved in this browser</span>
            </div>
          </section>

          <div className="workflow-bottom-note">
            <Users size={15} />
            <span>Need to update the team first?</span>
            <Link href="/employees">Manage employees <ArrowRight size={14} /></Link>
          </div>
        </div>
      </section>
    </main>
  );
}

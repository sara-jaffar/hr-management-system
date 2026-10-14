"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Clock3,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { useAttendance } from "@/hooks/use-attendance";
import { useEmployees } from "@/hooks/use-employees";
import { useLocalDate } from "@/hooks/use-local-date";
import { usePayroll } from "@/hooks/use-payroll";
import { formatMoney } from "@/lib/payroll";

export default function Home() {
  const [query, setQuery] = useState("");
  const today = useLocalDate();
  const { employees, error, reset } = useEmployees();
  const { records: attendanceRecords } = useAttendance();
  const { records: payrollRecords } = usePayroll();
  const currentPeriod = today.slice(0, 7);
  const filteredEmployees = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return employees;

    return employees.filter((employee) =>
      [employee.name, employee.email, employee.role, employee.department].some(
        (value) => value.toLowerCase().includes(normalizedQuery),
      ),
    );
  }, [employees, query]);
  const activeEmployees = employees.filter((employee) => employee.status === "Active").length;
  const attendanceHeadcount = employees.filter((employee) => employee.status !== "Inactive").length;
  const todaysAttendance = attendanceRecords.filter((record) => record.date === today);
  const presentCount = todaysAttendance.filter((record) => record.status === "Present" || record.status === "Late").length;
  const employeesOnLeave = todaysAttendance.filter((record) => record.status === "On leave").length;
  const attendanceRate = attendanceHeadcount ? Math.round((presentCount / attendanceHeadcount) * 100) : 0;
  const payrollTotal = payrollRecords
    .filter((record) => record.period === currentPeriod)
    .reduce((sum, record) => sum + record.basePayCents + record.bonusCents - record.deductionsCents, 0);
  const recentStarters = [...employees]
    .filter((employee) => employee.startDate)
    .sort((first, second) => second.startDate.localeCompare(first.startDate))
    .slice(0, 3);

  return (
    <main className="app-shell" id="overview">
      <AppSidebar activePage="overview" />

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Overview</strong>
          </div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input
                aria-label="Search employees"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search employees..."
                type="search"
                value={query}
              />
              <kbd>⌘ K</kbd>
            </label>
            <button className="icon-button notification-button" aria-label="Notifications" type="button">
              <Bell size={19} />
              <span />
            </button>
            <span className="topbar-avatar">SC</span>
          </div>
        </header>

        <div className="page-content">
          {error && (
            <div className="directory-error" role="alert">
              <span>{error}</span>
              <button className="secondary-button" onClick={reset} type="button">Restore sample directory</button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <p className="eyebrow">PEOPLE OPERATIONS / WORKSPACE OVERVIEW</p>
              <h1>Your team, at a glance</h1>
              <p className="page-subtitle">A clear view of your people and today&apos;s work.</p>
            </div>
            <Link className="primary-button" href="/employees">Manage employees <ArrowRight size={15} /></Link>
          </div>

          <section className="stats-grid" aria-label="Workforce summary">
            <article className="stat-card">
              <div className="stat-topline">
                <span className="stat-label">Total employees</span>
                <span className="stat-icon purple"><Users size={18} /></span>
              </div>
              <strong className="stat-value">{employees.length}</strong>
              <div className="stat-foot">
                <span>Active employment status</span>
              </div>
            </article>
            <article className="stat-card">
              <div className="stat-topline">
                <span className="stat-label">Active employees</span>
                <span className="stat-icon green"><Clock3 size={18} /></span>
              </div>
              <strong className="stat-value">{activeEmployees} <small>/ {employees.length}</small></strong>
              <div className="stat-foot">
                <span>{presentCount} recorded present</span>
              </div>
            </article>
            <article className="stat-card" id="leave">
              <div className="stat-topline">
                <span className="stat-label">On leave</span>
                <span className="stat-icon amber"><CalendarDays size={18} /></span>
              </div>
              <strong className="stat-value">{employeesOnLeave.toString().padStart(2, "0")}</strong>
              <div className="stat-foot">
                <span>{employeesOnLeave.toString().padStart(2, "0")}</span>
                <span>recorded today</span>
              </div>
            </article>
            <Link className="stat-card stat-card-link" href="/payroll" id="payroll">
              <div className="stat-topline">
                <span className="stat-label">Payroll this month</span>
                <span className="stat-icon blue"><Wallet size={18} /></span>
              </div>
              <strong className="stat-value">{formatMoney(payrollTotal)}</strong>
              <div className="stat-foot">
                <span>Current month demo register</span>
              </div>
            </Link>
          </section>

          <section className="content-grid">
            <article className="panel employee-panel" id="employees">
              <div className="panel-heading">
                <div>
                  <h2>People</h2>
                  <p>A snapshot of your growing team.</p>
                </div>
                <Link className="text-link" href="/employees">View all <ArrowRight size={15} /></Link>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>EMPLOYEE</th>
                      <th>ROLE</th>
                      <th>DEPARTMENT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((employee) => (
                      <tr key={employee.email}>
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
                        <td><span className={`status-pill ${employee.status === "Active" ? "status-full" : employee.status === "On leave" ? "status-part" : "status-inactive"}`}><i />{employee.status}</span></td>
                      </tr>
                    ))}
                    {filteredEmployees.length === 0 && (
                      <tr>
                        <td className="empty-state" colSpan={4}>No employees match &ldquo;{query}&rdquo;.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="table-footer">
                <span>Showing <strong>{filteredEmployees.length}</strong> of {employees.length} employees</span>
                <Link href="/employees">Browse directory <ArrowRight size={14} /></Link>
              </div>
            </article>

            <div className="right-column">
              <article className="panel attendance-panel" id="attendance">
                <div className="panel-heading">
                  <div>
                    <h2>Today&apos;s attendance</h2>
                    <p>{presentCount} of {attendanceHeadcount} marked present</p>
                  </div>
                  <Link className="text-link" href="/attendance">Register <ArrowRight size={14} /></Link>
                </div>
                <div className="attendance-summary">
                  <div className="attendance-number">
                    <strong>{attendanceRate}<span>%</span></strong>
                    <small>of team in register</small>
                  </div>
                  <div
                    className="attendance-ring"
                    aria-label={`${attendanceRate} percent attendance`}
                    style={{ background: `conic-gradient(#577260 0deg ${attendanceRate * 3.6}deg, #e9ece8 ${attendanceRate * 3.6}deg 360deg)` }}
                  >
                    <span>{attendanceRate}%</span>
                  </div>
                </div>
                <div className="attendance-legend">
                  <span><i className="legend-present" /> Present <strong>{presentCount}</strong></span>
                  <span><i className="legend-away" /> Not recorded <strong>{Math.max(attendanceHeadcount - todaysAttendance.length, 0)}</strong></span>
                </div>
              </article>

              <article className="panel birthdays-panel" id="events">
                <div className="panel-heading">
                  <div>
                    <h2>Recent starters</h2>
                    <p>Latest additions to the directory</p>
                  </div>
                  <Link className="subtle-link" href="/employees">Directory</Link>
                </div>
                {recentStarters.map((employee) => (
                  <div className="event-row" key={employee.id}>
                    <span className="employee-avatar mint">
                      {employee.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                    <div className="event-copy"><strong>{employee.name}</strong><small>{employee.role} · {employee.department}</small></div>
                    <span className="event-days">{new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(`${employee.startDate}T12:00:00`))}</span>
                  </div>
                ))}
                {recentStarters.length === 0 && (
                  <div className="recent-empty">Add start dates to employee profiles to see recent starters.</div>
                )}
              </article>
            </div>
          </section>

          <footer className="page-footer">
            <span>© 2026 Peoplewise, Inc.</span>
            <span>Made for people, built for teams.</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

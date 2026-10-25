import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

function todayUtc(): Date {
  return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export default async function EmployeePage() {
  const session = await requireRole(["EMPLOYEE"]);
  const employee = await prisma.employee.findFirst({
    where: { userId: session.user.id, deletedAt: null },
    select: {
      id: true,
      status: true,
      startDate: true,
      phone: true,
      user: { select: { email: true } },
      department: { select: { name: true } },
      position: { select: { title: true } },
    },
  });
  if (!employee) throw new Error("Your user account does not have an employee profile.");

  const attendance = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: todayUtc() } },
    select: { status: true, clockIn: true, clockOut: true },
  });

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Employee</strong></div></header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">MY PROFILE</p><h1>{session.user.name}</h1><p className="page-subtitle">Your employee profile, attendance, leave allowance, and payslips.</p></div><span className={`status-pill status-${employee.status.toLowerCase()}`}>{employee.status.replace("_", " ")}</span></div>
          <section className="stats-grid" aria-label="My work summary">
            <article className="stat-card"><span className="stat-label">Position</span><strong className="stat-value">{employee.position.title}</strong><div className="stat-foot"><span>{employee.department.name} · {employee.status}</span></div></article>
            <article className="stat-card"><span className="stat-label">Today&apos;s attendance</span><strong className="stat-value">{attendance?.status ?? "Not recorded"}</strong><div className="stat-foot"><span>{attendance?.clockIn ? `Clocked in at ${attendance.clockIn.toISOString().slice(11, 16)} UTC` : "No clock-in recorded"}</span></div></article>
          </section>
          <section className="panel profile-details"><h2>Employee information</h2><dl><div><dt>Work email</dt><dd>{employee.user.email}</dd></div><div><dt>Phone</dt><dd>{employee.phone ?? "Not provided"}</dd></div><div><dt>Start date</dt><dd>{employee.startDate.toISOString().slice(0, 10)}</dd></div><div><dt>Leave allowance</dt><dd>30 days per calendar year</dd></div></dl></section>
        </div>
      </section>
    </main>
  );
}

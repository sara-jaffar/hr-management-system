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
          <div className="page-heading"><div><p className="eyebrow">MY WORKSPACE</p><h1>Hello, {session.user.name}</h1><p className="page-subtitle">Your profile and today&apos;s attendance.</p></div></div>
          <section className="stats-grid" aria-label="My work summary">
            <article className="stat-card"><span className="stat-label">Profile</span><strong className="stat-value">{employee.position.title}</strong><div className="stat-foot"><span>{employee.department.name} · {employee.status}</span></div></article>
            <article className="stat-card"><span className="stat-label">Today&apos;s attendance</span><strong className="stat-value">{attendance?.status ?? "Not recorded"}</strong><div className="stat-foot"><span>{attendance?.clockIn ? `Clocked in at ${attendance.clockIn.toISOString().slice(11, 16)} UTC` : "No clock-in recorded"}</span></div></article>
          </section>
        </div>
      </section>
    </main>
  );
}

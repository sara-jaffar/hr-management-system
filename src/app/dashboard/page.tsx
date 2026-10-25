import Link from "next/link";
import { requireSession } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { AppSidebar } from "@/components/app-sidebar";

export const instant = false;

export default async function DashboardPage() {
  const session = await requireSession();
  if (session.user.role !== "HR_ADMIN") {
    throw new Error("Only HR administrators have access to the HR dashboard.");
  }

  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const [activeUsers, attendanceCount, latestPayroll, salaryCount, pendingLeave, onLeaveToday] = await prisma.$transaction([
    prisma.user.count({ where: { status: "ACTIVE" } }),
    prisma.attendanceRecord.count({ where: { date: today } }),
    prisma.payrollRun.findFirst({ orderBy: { month: "desc" }, select: { month: true, status: true, _count: { select: { payslips: true } } } }),
    prisma.salaryStructure.count({ where: { currency: "BHD" } }),
    prisma.leaveRequest.count({ where: { status: "PENDING" } }),
    prisma.leaveRequest.findMany({ where: { status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } }, distinct: ["employeeId"], select: { employeeId: true } }),
  ]);

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>HR dashboard</strong></div></header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">PEOPLE OPERATIONS</p><h1>HR dashboard</h1><p className="page-subtitle">A complete operational view of your workforce, attendance, leave, and Bahrain payroll.</p></div></div>
          <section className="stats-grid" aria-label="HR metrics">
            <article className="stat-card"><span className="stat-label">Active users</span><strong className="stat-value">{activeUsers}</strong><div className="stat-foot"><span>Enabled accounts</span></div></article>
            <article className="stat-card"><span className="stat-label">Attendance records today</span><strong className="stat-value">{attendanceCount}</strong><div className="stat-foot"><span>Clock-ins and managed records</span></div></article>
            <article className="stat-card"><span className="stat-label">Pending leave</span><strong className="stat-value">{pendingLeave}</strong><div className="stat-foot"><span>Requests requiring workflow action</span></div></article>
            <article className="stat-card"><span className="stat-label">On leave today</span><strong className="stat-value">{onLeaveToday.length}</strong><div className="stat-foot"><span>Users with approved leave today</span></div></article>
            <article className="stat-card"><span className="stat-label">BHD salary structures</span><strong className="stat-value">{salaryCount}</strong><div className="stat-foot"><span>Configured Bahrain salaries</span></div></article>
          </section>
          <section className="panel dashboard-summary-grid">
            <div><p className="eyebrow">PAYROLL</p><h2>{latestPayroll ? `${latestPayroll.month.toISOString().slice(0, 7)} payroll` : "No payroll run yet"}</h2><p>{latestPayroll ? `${latestPayroll._count.payslips} payslips · ${latestPayroll.status}` : "Create salary structures and run payroll in BHD."}</p><Link className="primary-button" href="/payroll">Open payroll</Link></div>
            <div><p className="eyebrow">WORKFORCE</p><h2>People and approvals</h2><p>Manage users, review leave approvals, and monitor attendance from one HR workspace.</p><div className="dashboard-link-row"><Link className="secondary-button" href="/admin/people">Manage users</Link><Link className="secondary-button" href="/leave">Review leave</Link></div></div>
          </section>
        </div>
      </section>
    </main>
  );
}

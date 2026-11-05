import Link from "next/link";
import { requireSession } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { AppSidebar } from "@/components/app-sidebar";
import { listJobs } from "@/lib/recruitment-queries";

export const instant = false;

export default async function DashboardPage() {
  const session = await requireSession();
  if (session.user.role !== "HR_ADMIN") {
    throw new Error("Only HR administrators have access to the HR dashboard.");
  }

  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const [activeUsers, attendanceCount, pendingLeave, onLeaveToday] = await prisma.$transaction([
    prisma.user.count({ where: { status: "ACTIVE" } }),
    prisma.attendanceRecord.count({ where: { date: today } }),
    prisma.leaveRequest.count({ where: { status: "PENDING" } }),
    prisma.leaveRequest.findMany({ where: { status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } }, distinct: ["employeeId"], select: { employeeId: true } }),
  ]);
  const jobs = await listJobs();
  const openJobs = jobs.filter((job) => job.status === "OPEN").length;
  const pendingJobRequests = jobs.filter((job) => job.status === "REQUESTED").length;
  const candidatesInPipeline = jobs.reduce((total, job) => total + job.inPipelineCount, 0);

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>HR dashboard</strong></div></header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">PEOPLE OPERATIONS</p><h1>HR dashboard</h1><p className="page-subtitle">A complete operational view of your workforce, attendance, and leave.</p></div></div>
          <section className="stats-grid" aria-label="HR metrics">
            <Link className="stat-card stat-card-link" href="/admin/people"><span className="stat-label">Active people</span><strong className="stat-value">{activeUsers}</strong><div className="stat-foot"><span>Open people directory</span></div></Link>
            <Link className="stat-card stat-card-link" href="/attendance"><span className="stat-label">Attendance today</span><strong className="stat-value">{attendanceCount}</strong><div className="stat-foot"><span>Review today&apos;s register</span></div></Link>
            <Link className="stat-card stat-card-link" href="/leave?tab=all&status=PENDING"><span className="stat-label">Pending leave</span><strong className="stat-value">{pendingLeave}</strong><div className="stat-foot"><span>Requests needing action</span></div></Link>
            <Link className="stat-card stat-card-link" href="/leave?tab=all&status=APPROVED"><span className="stat-label">On leave today</span><strong className="stat-value">{onLeaveToday.length}</strong><div className="stat-foot"><span>View approved time away</span></div></Link>
          </section>
          <section className="overview-links" aria-label="HR workspace shortcuts">
            <Link className="overview-link-card" href="/admin/people"><span className="overview-link-kicker">PEOPLE</span><strong>People directory</strong><span>Manage accounts, profiles, and employee records.</span></Link>
            <Link className="overview-link-card" href="/admin/departments"><span className="overview-link-kicker">STRUCTURE</span><strong>Departments</strong><span>Keep teams, managers, and positions organized.</span></Link>
            <Link className="overview-link-card" href="/attendance"><span className="overview-link-kicker">TIME</span><strong>Attendance</strong><span>Check records and update the daily register.</span></Link>
            <Link className="overview-link-card" href="/leave?tab=all"><span className="overview-link-kicker">TIME OFF</span><strong>Leave approvals</strong><span>{pendingLeave} request{pendingLeave === 1 ? "" : "s"} currently need review.</span></Link>
            <Link className="overview-link-card" href="/recruitment"><span className="overview-link-kicker">HIRING</span><strong>Jobs &amp; candidates</strong><span>{openJobs} open job{openJobs === 1 ? "" : "s"} · {candidatesInPipeline} candidates in pipeline.</span></Link>
            <Link className="overview-link-card" href="/recruitment/requests"><span className="overview-link-kicker">WORK QUEUE</span><strong>Job requests</strong><span>{pendingJobRequests} request{pendingJobRequests === 1 ? "" : "s"} waiting for a decision.</span></Link>
            <Link className="overview-link-card" href="/recruitment/interviews"><span className="overview-link-kicker">SCHEDULE</span><strong>Interviews</strong><span>Coordinate interviewer feedback and next steps.</span></Link>
            <Link className="overview-link-card" href="/profile"><span className="overview-link-kicker">ACCOUNT</span><strong>My profile</strong><span>Review your own details and account settings.</span></Link>
          </section>
          <section className="panel dashboard-summary-grid">
            <div><p className="eyebrow">HR CONTROL CENTER</p><h2>Everything in one place</h2><p>Use the shortcuts above to move straight into the task you need. Counts link to filtered views so the next action is always close at hand.</p><div className="dashboard-link-row"><Link className="primary-button" href="/recruitment">Open recruitment</Link><Link className="secondary-button" href="/profile">View my profile</Link></div></div>
          </section>
        </div>
      </section>
    </main>
  );
}

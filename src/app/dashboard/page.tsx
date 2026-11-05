import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireSession } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { AppSidebar } from "@/components/app-sidebar";
import { listJobs } from "@/lib/recruitment-queries";
import { getRecruitmentInboxCounts } from "@/app/actions/recruitment-inbox";

export const instant = false;

export default async function DashboardPage() {
  const session = await requireSession();
  if (session.user.role !== "HR_ADMIN") {
    throw new Error("Only HR administrators have access to the HR dashboard.");
  }

  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const [activeUsers, attendanceCount, pendingLeave] = await prisma.$transaction([
    prisma.user.count({ where: { status: "ACTIVE" } }),
    prisma.attendanceRecord.count({ where: { date: today } }),
    prisma.leaveRequest.count({ where: { status: "PENDING" } }),
  ]);
  const [jobs, recruitmentCounts] = await Promise.all([listJobs(), getRecruitmentInboxCounts()]);
  const pendingJobRequests = jobs.filter((job) => job.status === "REQUESTED").length;
  const missingAttendance = Math.max(0, activeUsers - attendanceCount);

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>HR dashboard</strong></div></header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">PEOPLE OPERATIONS</p><h1>HR action center</h1><p className="page-subtitle">The work waiting for your attention, all in one place.</p></div></div>
          <section className="task-panel" aria-label="HR tasks to complete">
            <div className="task-panel-heading"><div><h2>Tasks to complete</h2><p>Open a task to continue in its full workspace.</p></div></div>
            <div className="task-list">
              {pendingLeave > 0 ? <Link className="task-row" href="/leave?tab=all&status=PENDING"><span className="task-row-copy"><strong>Review pending leave requests</strong><small>{pendingLeave} request{pendingLeave === 1 ? "" : "s"} waiting for HR approval</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
              {pendingJobRequests > 0 ? <Link className="task-row" href="/recruitment/requests"><span className="task-row-copy"><strong>Review job requests</strong><small>{pendingJobRequests} request{pendingJobRequests === 1 ? "" : "s"} waiting for a decision</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
              {recruitmentCounts.candidates > 0 ? <Link className="task-row" href="/recruitment/review"><span className="task-row-copy"><strong>Review shortlisted candidates</strong><small>{recruitmentCounts.candidates} candidate{recruitmentCounts.candidates === 1 ? "" : "s"} need attention</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
              {recruitmentCounts.interviews > 0 ? <Link className="task-row" href="/recruitment/interviews"><span className="task-row-copy"><strong>Complete interview feedback</strong><small>{recruitmentCounts.interviews} interview{recruitmentCounts.interviews === 1 ? "" : "s"} need feedback</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
              {missingAttendance > 0 ? <Link className="task-row" href="/attendance"><span className="task-row-copy"><strong>Complete today&apos;s attendance</strong><small>{missingAttendance} active record{missingAttendance === 1 ? "" : "s"} not recorded yet</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
              {pendingLeave === 0 && pendingJobRequests === 0 && recruitmentCounts.candidates === 0 && recruitmentCounts.interviews === 0 && missingAttendance === 0 ? <p className="task-empty"><strong>You&apos;re all caught up</strong><span>There are no HR tasks waiting for you.</span></p> : null}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

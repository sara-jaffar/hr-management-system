import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { listMyInterviews } from "@/lib/recruitment-interviews";
import { listMyJobRequests } from "@/lib/recruitment-queries";
import { getRecruitmentInboxCounts } from "@/app/actions/recruitment-inbox";
import { asStrings } from "@/lib/score";

export const instant = false;

export default async function ManagerPage() {
  const session = await requireRole(["MANAGER"]);
  const manager = await prisma.employee.findFirst({
    where: { userId: session.user.id, deletedAt: null },
    select: {
      id: true,
      department: { select: { name: true } },
      managedDepartment: { select: { name: true } },
    },
  });

  const team = manager
    ? await prisma.employee.findMany({
        where: { managerId: manager.id, deletedAt: null },
        select: {
          id: true,
          status: true,
          position: { select: { title: true } },
          user: { select: { name: true, email: true, profile: { select: { skills: true, totalExperienceYears: true, completedAt: true } } } },
        },
        orderBy: { user: { name: "asc" } },
      })
    : [];

  const departmentName = manager?.managedDepartment?.name ?? manager?.department.name ?? null;
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const teamIds = team.map((member) => member.id);
  const activeTeam = team.filter((member) => member.status === "ACTIVE");
  const activeTeamIds = activeTeam.map((member) => member.id);
  const [attendanceToday, pendingLeave, upcomingLeave, jobRequests, interviews, recruitmentCounts] = manager
    ? await Promise.all([
        prisma.attendanceRecord.findMany({
          where: { employeeId: { in: activeTeamIds }, date: today },
          select: { employeeId: true, status: true },
        }),
        prisma.leaveRequest.count({ where: { employeeId: { in: teamIds }, status: "PENDING" } }),
        prisma.leaveRequest.findMany({
          where: { employeeId: { in: teamIds }, status: "APPROVED", startDate: { gte: today } },
          orderBy: { startDate: "asc" },
          take: 5,
          select: {
            id: true,
            type: true,
            startDate: true,
            endDate: true,
            days: true,
            employee: { select: { user: { select: { name: true } } } },
          },
        }),
        listMyJobRequests(),
        listMyInterviews(),
        getRecruitmentInboxCounts(),
      ])
    : [[], 0, [], [], [], { candidates: 0, interviews: 0 }];
  const presentToday = attendanceToday.filter((record) => record.status === "PRESENT" || record.status === "LATE").length;
  const lateToday = attendanceToday.filter((record) => record.status === "LATE").length;
  const absentToday = attendanceToday.filter((record) => record.status === "ABSENT").length;
  const unrecordedToday = Math.max(0, activeTeam.length - attendanceToday.length);
  const incompleteProfiles = team.filter((member) => !member.user.profile?.completedAt).length;
  const waitingInterviews = interviews.filter((interview) => interview.status === "SCHEDULED").length;
  const openJobRequests = jobRequests.filter((job) => job.status === "OPEN" || job.status === "REQUESTED").length;

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Manager</strong></div></header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">TEAM WORKSPACE</p>
              <h1>Welcome, {session.user.name}</h1>
              <p className="page-subtitle">
                {departmentName ? `Your team in ${departmentName}.` : "A focused view of your direct reports."}
              </p>
            </div>
          </div>

          {!manager ? (
            <div className="profile-warning" role="note">
              <p>HR has not placed you in a department yet. Your team appears here as soon as that is done.</p>
              <Link className="text-link" href="/profile">Check my profile</Link>
            </div>
          ) : (
            <>
              <section className="task-panel" aria-label="Manager tasks to complete">
                <div className="task-panel-heading"><div><h2>Tasks to complete</h2><p>Open a task to continue in its full workspace.</p></div></div>
                <div className="task-list">
                  {pendingLeave > 0 ? <Link className="task-row" href="/leave?tab=team&status=PENDING"><span className="task-row-copy"><strong>Review team leave requests</strong><small>{pendingLeave} request{pendingLeave === 1 ? "" : "s"} waiting for your decision</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
                  {unrecordedToday > 0 ? <Link className="task-row" href="/attendance"><span className="task-row-copy"><strong>Complete team attendance</strong><small>{unrecordedToday} active record{unrecordedToday === 1 ? "" : "s"} not recorded today</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
                  {recruitmentCounts.candidates > 0 ? <Link className="task-row" href="/recruitment/review"><span className="task-row-copy"><strong>Review shortlisted candidates</strong><small>{recruitmentCounts.candidates} candidate{recruitmentCounts.candidates === 1 ? "" : "s"} need your decision</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
                  {waitingInterviews > 0 ? <Link className="task-row" href="/recruitment/interviews"><span className="task-row-copy"><strong>Complete interview feedback</strong><small>{waitingInterviews} interview{waitingInterviews === 1 ? "" : "s"} waiting for your feedback</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
                  {incompleteProfiles > 0 ? <Link className="task-row" href="/employees"><span className="task-row-copy"><strong>Follow up on team profiles</strong><small>{incompleteProfiles} direct report{incompleteProfiles === 1 ? "" : "s"} need profile information</small></span><ArrowRight aria-hidden="true" size={19} /></Link> : null}
                  {pendingLeave === 0 && unrecordedToday === 0 && recruitmentCounts.candidates === 0 && waitingInterviews === 0 && incompleteProfiles === 0 ? <p className="task-empty"><strong>You&apos;re all caught up</strong><span>There are no manager tasks waiting for you.</span></p> : null}
                </div>
              </section>

              <section className="dashboard-summary-grid">
                <div>
                  <p className="eyebrow">ATTENDANCE</p>
                  <h2>Today&apos;s register</h2>
                  <p>{presentToday} present, including {lateToday} late arrival{lateToday === 1 ? "" : "s"}. {absentToday} marked absent and {unrecordedToday} not recorded.</p>
                  <div className="dashboard-link-row"><Link className="secondary-button" href="/attendance">Open attendance</Link></div>
                </div>
                <div>
                  <p className="eyebrow">PEOPLE</p>
                  <h2>Team readiness</h2>
                  <p>{incompleteProfiles} of {team.length} profile{team.length === 1 ? "" : "s"} need completion. Keep employee information current for better planning.</p>
                  <div className="dashboard-link-row"><Link className="secondary-button" href="/employees">View people</Link></div>
                </div>
                <div>
                  <p className="eyebrow">RECRUITMENT</p>
                  <h2>Hiring workload</h2>
                  <p>{openJobRequests} active job request{openJobRequests === 1 ? "" : "s"} and {waitingInterviews} interview{waitingInterviews === 1 ? "" : "s"} waiting for your feedback.</p>
                  <div className="dashboard-link-row"><Link className="secondary-button" href="/recruitment/requests">View job requests</Link><Link className="secondary-button" href="/recruitment/interviews">View interviews</Link></div>
                </div>
              </section>

              <section className="panel workflow-table-panel">
                <div className="workflow-table-toolbar">
                  <div><h2>Upcoming team leave</h2><p>Approved time away starting today or later.</p></div>
                  <Link className="table-action-link" href="/leave?tab=team">View leave requests</Link>
                </div>
                {upcomingLeave.length === 0 ? (
                  <p className="empty-state">No approved team leave is scheduled.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="directory-table">
                      <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th></tr></thead>
                      <tbody>
                        {upcomingLeave.map((leave) => (
                          <tr key={leave.id}>
                            <td><strong>{leave.employee.user.name}</strong></td>
                            <td>{leave.type}</td>
                            <td>{leave.startDate.toISOString().slice(0, 10)} – {leave.endDate.toISOString().slice(0, 10)}</td>
                            <td>{leave.days}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="panel workflow-table-panel">
                <div className="workflow-table-toolbar">
                  <div><h2>My team</h2><p>Position and skills of your direct reports.</p></div>
                </div>
                {team.length === 0 ? (
                  <p className="empty-state">Nobody reports to you yet. HR adds people to your department.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="directory-table">
                      <thead><tr><th>Name</th><th>Position</th><th>Skills</th><th>Experience</th><th>Status</th></tr></thead>
                      <tbody>
                        {team.map((member) => {
                          const skills = asStrings(member.user.profile?.skills);
                          return (
                            <tr key={member.id}>
                              <td><strong>{member.user.name}</strong><small>{member.user.email}</small></td>
                              <td>{member.position.title}</td>
                              <td>
                                {skills.length > 0 ? (
                                  <ul className="chip-row">
                                    {skills.slice(0, 3).map((skill) => <li className="chip" key={skill}>{skill}</li>)}
                                    {skills.length > 3 ? <li className="chip chip-soft">+{skills.length - 3}</li> : null}
                                  </ul>
                                ) : "—"}
                              </td>
                              <td>{member.user.profile ? `${member.user.profile.totalExperienceYears} yrs` : "—"}</td>
                              <td><span className={`status-pill status-${member.status.toLowerCase()}`}>{member.status.replace("_", " ")}</span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { listMyInterviews } from "@/lib/recruitment-interviews";
import { listMyJobRequests } from "@/lib/recruitment-queries";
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
  const [attendanceToday, pendingLeave, onLeaveToday, upcomingLeave, jobRequests, interviews] = manager
    ? await Promise.all([
        prisma.attendanceRecord.findMany({
          where: { employeeId: { in: activeTeamIds }, date: today },
          select: { employeeId: true, status: true },
        }),
        prisma.leaveRequest.count({ where: { employeeId: { in: teamIds }, status: "PENDING" } }),
        prisma.leaveRequest.findMany({
          where: { employeeId: { in: teamIds }, status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
          distinct: ["employeeId"],
          select: { employeeId: true },
        }),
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
      ])
    : [[], 0, [], [], [], []];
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
              <section className="stats-grid" aria-label="Team summary">
                <article className="stat-card">
                  <span className="stat-label">Active team</span>
                  <strong className="stat-value">{activeTeam.length}</strong>
                  <div className="stat-foot"><span>{team.length} direct report{team.length === 1 ? "" : "s"} total</span></div>
                </article>
                <article className="stat-card">
                  <span className="stat-label">Present today</span>
                  <strong className="stat-value">{presentToday}</strong>
                  <div className="stat-foot"><span>{lateToday} late · {absentToday} absent</span></div>
                </article>
                <article className="stat-card">
                  <span className="stat-label">Pending leave</span>
                  <strong className="stat-value">{pendingLeave}</strong>
                  <div className="stat-foot"><span>Requests needing your review</span></div>
                </article>
                <article className="stat-card">
                  <span className="stat-label">On leave today</span>
                  <strong className="stat-value">{onLeaveToday.length}</strong>
                  <div className="stat-foot"><span>{unrecordedToday} attendance record{unrecordedToday === 1 ? "" : "s"} missing</span></div>
                </article>
              </section>

              <section className="overview-links" aria-label="Manager workspace shortcuts">
                <Link className="overview-link-card" href="/employees"><span className="overview-link-kicker">PEOPLE</span><strong>My team</strong><span>Review direct reports, roles, skills, and readiness.</span></Link>
                <Link className="overview-link-card" href="/attendance"><span className="overview-link-kicker">TIME</span><strong>Attendance</strong><span>See today&apos;s register and manage team records.</span></Link>
                <Link className="overview-link-card" href="/leave?tab=team"><span className="overview-link-kicker">TIME OFF</span><strong>Team leave</strong><span>{pendingLeave} request{pendingLeave === 1 ? "" : "s"} waiting for your decision.</span></Link>
                <Link className="overview-link-card" href="/recruitment/requests"><span className="overview-link-kicker">HIRING</span><strong>Job requests</strong><span>{openJobRequests} active request{openJobRequests === 1 ? "" : "s"} created by you.</span></Link>
                <Link className="overview-link-card" href="/recruitment/review"><span className="overview-link-kicker">CANDIDATES</span><strong>Candidate reviews</strong><span>Review shortlisted candidates for your department.</span></Link>
                <Link className="overview-link-card" href="/recruitment/interviews"><span className="overview-link-kicker">SCHEDULE</span><strong>My interviews</strong><span>{waitingInterviews} interview{waitingInterviews === 1 ? "" : "s"} waiting for feedback.</span></Link>
                <Link className="overview-link-card" href="/profile"><span className="overview-link-kicker">ACCOUNT</span><strong>My profile</strong><span>Keep your own profile and account information current.</span></Link>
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
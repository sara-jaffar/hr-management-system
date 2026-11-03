import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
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
          user: { select: { name: true, email: true, profile: { select: { skills: true, totalExperienceYears: true } } } },
        },
        orderBy: { user: { name: "asc" } },
      })
    : [];

  const departmentName = manager?.managedDepartment?.name ?? manager?.department.name ?? null;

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
            <div className="payroll-warning" role="note">
              <p>HR has not placed you in a department yet. Your team appears here as soon as that is done.</p>
              <Link className="text-link" href="/profile">Check my profile</Link>
            </div>
          ) : (
            <>
              <section className="stats-grid" aria-label="Team summary">
                <article className="stat-card">
                  <span className="stat-label">Direct reports</span>
                  <strong className="stat-value">{team.length}</strong>
                  <div className="stat-foot"><span>Employees assigned to you</span></div>
                </article>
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
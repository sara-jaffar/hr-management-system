import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { ReactivateEmployeeForm } from "@/components/reactivate-employee-form";
import { requireRole } from "@/lib/auth-authorization";
import { readProfile } from "@/lib/profile";
import { prisma } from "@/lib/prisma";

export const instant = false;

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

export default async function DeactivatedPeoplePage() {
  const actor = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);

  const [people, departments] = await Promise.all([
    prisma.employee.findMany({
      where: {
        deletedAt: { not: null },
        status: "TERMINATED",
        ...(actor.user.role === "HR_ADMIN" ? { user: { role: { not: "SUPER_ADMIN" as const } } } : {}),
      },
      select: {
        id: true,
        deletedAt: true,
        department: { select: { name: true } },
        position: { select: { title: true } },
        user: { select: { name: true, email: true, deactivationReason: true, profile: { select: { skills: true } } } },
      },
      orderBy: { deletedAt: "desc" },
    }),
    prisma.department.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        positions: { where: { deletedAt: null }, select: { id: true, title: true }, orderBy: { title: "asc" } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <main className="app-shell">
      <AppSidebar activePage="deactivated" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Deactivated people</strong>
          </div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">ADMINISTRATION</p>
              <h1>Deactivated people</h1>
              <p className="page-subtitle">
                Reactivating sends a person back through the invitation flow so they choose a new password.
              </p>
            </div>
          </div>

          <section className="panel workflow-table-panel">
            <div className="table-scroll" role="region" aria-label="Deactivated people" tabIndex={0}>
              <table className="directory-table">
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Last position</th>
                    <th scope="col">Deactivated</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Skills</th>
                    <th scope="col"><span className="sr-only">Profile</span></th>
                    <th scope="col">Reactivate</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((person) => (
                    <tr key={person.id}>
                      <td>
                        <div className="employee-cell">
                          <span className="employee-avatar">{initials(person.user.name)}</span>
                          <div className="employee-info">
                            <strong>{person.user.name}</strong>
                            <small>{person.user.email}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="employee-info">
                          <strong>{person.position.title}</strong>
                          <small>{person.department.name}</small>
                        </div>
                      </td>
                      <td className="tabular">{person.deletedAt?.toISOString().slice(0, 10)}</td>
                      <td>
                        <span className="reason-truncate" title={person.user.deactivationReason ?? undefined}>
                          {person.user.deactivationReason ?? "-"}
                        </span>
                      </td>
                      <td>
                        <div className="chip-row">
                          {readProfile({
                            jobTitle: null,
                            phone: null,
                            location: null,
                            summary: null,
                            links: [],
                            skills: person.user.profile?.skills ?? [],
                            education: [],
                            languages: [],
                            certifications: [],
                            experience: [],
                            totalExperienceYears: 0,
                          }).skills.slice(0, 5).map((skill) => <span className="chip chip-soft" key={skill}>{skill}</span>)}
                          {!person.user.profile ? <span className="field-hint">No profile on file</span> : null}
                        </div>
                      </td>
                      <td>
                        <Link className="table-action-link" href={`/admin/deactivated/${person.id}`}>View profile</Link>
                      </td>
                      <td>
                        <ReactivateEmployeeForm employeeId={person.id} departments={departments} />
                      </td>
                    </tr>
                  ))}
                  {people.length === 0 ? (
                    <tr>
                      <td className="leave-empty" colSpan={7}>
                        <strong>No deactivated people</strong>
                        <span>Deactivated accounts will appear here.</span>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span><strong>{people.length}</strong> deactivated</span>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
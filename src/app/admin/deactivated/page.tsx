import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { ReactivateEmployeeForm } from "@/components/reactivate-employee-form";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function DeactivatedPeoplePage() {
  const actor = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);

  const [people, departments] = await Promise.all([
    prisma.employee.findMany({
      where: {
        deletedAt: { not: null },
        ...(actor.user.role === "HR_ADMIN" ? { user: { role: { not: "SUPER_ADMIN" as const } } } : {}),
      },
      select: {
        id: true,
        deletedAt: true,
        department: { select: { name: true } },
        position: { select: { title: true } },
        user: { select: { name: true, email: true, deactivationReason: true } },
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
                    <th scope="col">Last role</th>
                    <th scope="col">Deactivated</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Reactivate</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((person) => (
                    <tr key={person.id}>
                      <th scope="row">
                        {person.user.name}
                        <br />
                        <small>{person.user.email}</small>
                      </th>
                      <td>{person.position.title} · {person.department.name}</td>
                      <td className="tabular">{person.deletedAt?.toISOString().slice(0, 10)}</td>
                      <td>{person.user.deactivationReason ?? "-"}</td>
                      <td>
                        <ReactivateEmployeeForm employeeId={person.id} departments={departments} />
                      </td>
                    </tr>
                  ))}
                  {people.length === 0 ? (
                    <tr>
                      <td className="leave-empty" colSpan={5}>
                        <strong>No deactivated people</strong>
                        <span>Deactivated accounts will appear here.</span>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
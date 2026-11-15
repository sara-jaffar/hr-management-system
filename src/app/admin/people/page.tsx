import Link from "next/link";
import { listEmployees } from "@/app/actions/employees";
import { AppSidebar } from "@/components/app-sidebar";
import { DeactivateEmployeeButton } from "@/components/admin-person-actions";
import { UnassignedQueue, type UnassignedPerson } from "@/components/unassigned-queue";
import { requireRole } from "@/lib/auth-authorization";
import { suggestPlacement, type DepartmentChoice } from "@/lib/assignment-suggestions";
import { prisma } from "@/lib/prisma";
import { readProfile } from "@/lib/profile";

export const instant = false;

export default async function UserManagementPage() {
  const session = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const [result, unassignedUsers, departmentRows] = await Promise.all([
    listEmployees({ search: "", status: "CURRENT", page: 1, pageSize: 100 }),
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        role: { in: ["EMPLOYEE", "MANAGER"] },
        OR: [
          { employeeProfile: null },
          { employeeProfile: { is: { deletedAt: { not: null }, status: { not: "TERMINATED" } } } },
        ],
      },
      select: { id: true, name: true, email: true, role: true, profile: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.department.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        managerId: true,
        positions: { where: { deletedAt: null }, select: { id: true, title: true }, orderBy: { title: "asc" } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const departments: DepartmentChoice[] = departmentRows.map((department) => ({
    id: department.id,
    name: department.name,
    hasManager: department.managerId !== null,
    positions: department.positions,
  }));

  const people: UnassignedPerson[] = unassignedUsers.map((user) => {
    const values = user.profile ? readProfile(user.profile) : null;
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role === "MANAGER" ? "MANAGER" : "EMPLOYEE",
      jobTitle: values?.jobTitle || null,
      skills: values?.skills ?? [],
      hasProfile: values !== null,
      suggestion: values ? suggestPlacement(values.jobTitle, values.skills, departments) : null,
    };
  });

  return (
    <main className="app-shell">
      <AppSidebar activePage="employees" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>User management</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">ACCESS CONTROL</p>
              <h1>Manage users</h1>
              <p className="page-subtitle">Place new people in a department, then maintain access and employment status.</p>
            </div>
            <Link className="primary-button" href="/admin/invite">Invite user</Link>
          </div>

          <UnassignedQueue people={people} departments={departments} />

          <section className="panel workflow-table-panel" style={{ marginTop: 20 }}>
            <div className="workflow-table-toolbar"><div><h2>Accounts</h2><p>{result.total} users · access and employment status</p></div></div>
            <div className="table-scroll">
              <table className="directory-table">
                <thead><tr><th>User</th><th>Role</th><th>Department</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {result.employees.map((employee) => {
                    const status = employee.status === "ON_LEAVE" ? "ON_LEAVE" : employee.user.status;
                    return (
                      <tr className="clickable-table-row" key={employee.id}>
                        <td><Link className="table-row-link" href={`/admin/profiles/${employee.userId}`}><strong>{employee.user.name}</strong><small>{employee.user.email}</small></Link></td>
                        <td className="plain-role"><Link className="table-row-link" href={`/admin/profiles/${employee.userId}`}>{employee.user.role.replace("_", " ")}</Link></td>
                        <td><Link className="table-row-link" href={`/admin/profiles/${employee.userId}`}>{employee.department.name}</Link></td>
                        <td><Link className="table-row-link" href={`/admin/profiles/${employee.userId}`}><span className={`status-pill status-${status.toLowerCase()}`}>{status === "ON_LEAVE" ? "On leave" : employee.user.status}</span></Link></td>
                        <td>
                          <div className="admin-row-actions">
                            <Link className="table-action-link" href={`/admin/people/${employee.id}/edit`}>Edit</Link>
                            {employee.userId === session.user.id || (session.user.role === "HR_ADMIN" && employee.user.role === "SUPER_ADMIN")
                              ? <span className="admin-muted-action">Protected account</span>
                              : <DeactivateEmployeeButton employeeId={employee.id} employeeName={employee.user.name} />}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {result.employees.length === 0 ? <tr><td colSpan={5}>No users found.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
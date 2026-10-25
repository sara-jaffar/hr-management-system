import Link from "next/link";
import { listEmployees } from "@/app/actions/employees";
import { AppSidebar } from "@/components/app-sidebar";
import { DeactivateEmployeeButton } from "@/components/admin-person-actions";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function AdminPage() {
  const session = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  if (session.user.role === "SUPER_ADMIN") {
    const activeUsers = await prisma.user.count({ where: { status: "ACTIVE" } });
    return (
      <main className="app-shell">
        <AppSidebar activePage="overview" />
        <section className="main-area">
          <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Overview</strong></div></header>
          <div className="page-content">
            <div className="page-heading"><div><p className="eyebrow">SYSTEM OVERVIEW</p><h1>Welcome, {session.user.name}</h1><p className="page-subtitle">A privacy-first view of your workforce.</p></div><Link className="primary-button" href="/admin/people">Manage users</Link></div>
            <section className="stats-grid" aria-label="Super admin summary"><article className="stat-card"><span className="stat-label">Active users</span><strong className="stat-value">{activeUsers}</strong><div className="stat-foot"><span>Accounts currently enabled</span></div></article></section>
            <section className="panel"><div className="panel-heading"><div><h2>Access control</h2><p>Use user management to create, update, invite, or deactivate accounts. Compensation and payroll data is not shown here.</p></div></div></section>
          </div>
        </section>
      </main>
    );
  }
  const result = await listEmployees({ search: "", status: "ALL", page: 1, pageSize: 100 });

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>People</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div><p className="eyebrow">ADMINISTRATION / PEOPLE</p><h1>People and access</h1><p className="page-subtitle">Manage employee profiles and account access as an HR Admin.</p></div>
            <div className="admin-page-actions"><Link className="primary-button" href="/admin/invite">Add person</Link><Link className="secondary-button" href="/admin/reset-password">Reset password</Link></div>
          </div>
          <section className="admin-rules" aria-label="Administration rules">
            <strong>Rules</strong>
            <span>Invites expire after 48 hours.</span>
            <span>Reset links expire after 30 minutes.</span>
            <span>Delete is a reversible soft deactivation.</span>
            <span>HR Admins cannot modify Super Admins.</span>
          </section>
          <section className="panel workflow-table-panel" aria-label="All employees">
            <div className="workflow-table-toolbar"><div><h2>All employees</h2><p>{result.total} employee records</p></div></div>
            <div className="table-scroll"><table className="directory-table"><thead><tr><th>Person</th><th>Role</th><th>Department</th><th>Status</th><th>Actions</th></tr></thead><tbody>
              {result.employees.map((employee) => <tr key={employee.id}><td><strong>{employee.user.name}</strong><small>{employee.user.email}</small></td><td>{employee.user.role}</td><td>{employee.department.name}</td><td>{employee.user.status === "INVITED" ? "Invited" : employee.status}</td><td><div className="admin-row-actions"><Link className="table-action-link" href={`/admin/people/${employee.id}/edit`}>Edit</Link>{employee.userId === session.user.id ? <span className="admin-muted-action">Your account</span> : <DeactivateEmployeeButton employeeId={employee.id} />}</div></td></tr>)}
              {result.employees.length === 0 ? <tr><td colSpan={5}>No employees found.</td></tr> : null}
            </tbody></table></div>
          </section>
        </div>
      </section>
    </main>
  );
}

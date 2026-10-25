import Link from "next/link";
import { listEmployees } from "@/app/actions/employees";
import { AppSidebar } from "@/components/app-sidebar";
import { DeactivateEmployeeButton } from "@/components/admin-person-actions";
import { requireRole } from "@/lib/auth-authorization";

export const instant = false;

export default async function UserManagementPage() {
  const session = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const result = await listEmployees({ search: "", status: "ALL", page: 1, pageSize: 100 });

  return (
    <main className="app-shell">
      <AppSidebar activePage="employees" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>User management</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h1>Manage users</h1><p className="page-subtitle">Create and maintain access without exposing compensation details.</p></div><Link className="primary-button" href="/admin/invite">Invite user</Link></div>
          <section className="panel workflow-table-panel"><div className="workflow-table-toolbar"><div><h2>Accounts</h2><p>{result.total} users · access and employment status</p></div></div><div className="table-scroll"><table className="directory-table"><thead><tr><th>User</th><th>Role</th><th>Department</th><th>Status</th><th>Actions</th></tr></thead><tbody>{result.employees.map((employee) => { const status = employee.status === "ON_LEAVE" ? "ON_LEAVE" : employee.user.status; return <tr key={employee.id}><td><strong>{employee.user.name}</strong><small>{employee.user.email}</small></td><td className="plain-role">{employee.user.role.replace("_", " ")}</td><td>{employee.department.name}</td><td><span className={`status-pill status-${status.toLowerCase()}`}>{status === "ON_LEAVE" ? "On leave" : employee.user.status}</span><small className="employee-status-text">{employee.status}</small></td><td><div className="admin-row-actions"><Link className="table-action-link" href={`/admin/people/${employee.id}/edit`}>Edit</Link>{employee.userId === session.user.id || (session.user.role === "HR_ADMIN" && (employee.user.role === "SUPER_ADMIN" || employee.user.role === "MANAGER")) ? <span className="admin-muted-action">Protected account</span> : <DeactivateEmployeeButton employeeId={employee.id} />}</div></td></tr>; })}{result.employees.length === 0 ? <tr><td colSpan={5}>No users found.</td></tr> : null}</tbody></table></div></section>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function AdminPage() {
  const session = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const [userCount, employeeCount, activeUsers, invitedUsers] = await prisma.$transaction([
    prisma.user.count(),
    prisma.employee.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { status: "ACTIVE" } }),
    prisma.user.count({ where: { status: "INVITED" } }),
  ]);

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Admin</strong>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">ADMINISTRATION</p>
              <h1>Welcome, {session.user.name}</h1>
              <p className="page-subtitle">Manage people, access, attendance, and payroll.</p>
            </div>
          </div>
          <section className="stats-grid" aria-label="Administration summary">
            <article className="stat-card"><span className="stat-label">Users</span><strong className="stat-value">{userCount}</strong></article>
            <article className="stat-card"><span className="stat-label">Employees</span><strong className="stat-value">{employeeCount}</strong></article>
            <article className="stat-card"><span className="stat-label">Active accounts</span><strong className="stat-value">{activeUsers}</strong></article>
            <article className="stat-card"><span className="stat-label">Invited accounts</span><strong className="stat-value">{invitedUsers}</strong></article>
          </section>
          <section className="panel" aria-label="Pending items">
            <div className="panel-heading">
              <div><h2>Pending items</h2><p>Approvals and other workflows will appear here.</p></div>
            </div>
            <p className="empty-state">No pending items are currently connected.</p>
          </section>
        </div>
      </section>
    </main>
  );
}

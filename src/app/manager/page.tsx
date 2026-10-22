import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function ManagerPage() {
  const session = await requireRole(["MANAGER"]);
  const manager = await prisma.employee.findFirst({
    where: { userId: session.user.id, deletedAt: null },
    select: { id: true },
  });
  if (!manager) throw new Error("Your user account does not have an employee profile.");

  const teamSize = await prisma.employee.count({
    where: { managerId: manager.id, deletedAt: null },
  });

  return (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Manager</strong></div></header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">TEAM WORKSPACE</p><h1>Welcome, {session.user.name}</h1><p className="page-subtitle">A focused view of your direct reports.</p></div></div>
          <section className="stats-grid" aria-label="Team summary">
            <article className="stat-card"><span className="stat-label">Direct reports</span><strong className="stat-value">{teamSize}</strong><div className="stat-foot"><span>Employees assigned to you</span></div></article>
          </section>
          <section className="panel"><div className="panel-heading"><div><h2>Team workspace</h2><p>Team attendance and leave workflows will appear here.</p></div></div><p className="empty-state">No additional manager items are connected.</p></section>
        </div>
      </section>
    </main>
  );
}

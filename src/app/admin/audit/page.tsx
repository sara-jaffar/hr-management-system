import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { AuditAction } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

type Props = { searchParams: Promise<{ action?: string }> };
const ACTIONS = Object.values(AuditAction) as string[];

export default async function AuditLogPage({ searchParams }: Props) {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const { action } = await searchParams;
  const filter = action && ACTIONS.includes(action) ? (action as AuditAction) : undefined;

  const rows = await prisma.auditLog.findMany({
    where: filter ? { action: filter } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      actor: { select: { name: true, email: true } },
      subject: { select: { name: true, email: true } },
    },
  });

  return (
    <main className="app-shell">
      <AppSidebar activePage="audit" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Audit log</strong>
          </div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">ADMINISTRATION</p>
              <h1>Audit log</h1>
              <p className="page-subtitle">Who did what, and when. Showing the latest 200 events.</p>
            </div>
          </div>

          <form className="panel" method="get" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select className="ds-input" name="action" defaultValue={filter ?? ""} aria-label="Filter by action">
              <option value="">All actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <button className="secondary-button" type="submit">Filter</button>
            <Link className="cv-link" href={`/admin/audit/export${filter ? `?action=${filter}` : ""}`}>
              Export CSV
            </Link>
          </form>

          <section className="panel" style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Subject</th>
                  <th>Result</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.createdAt.toISOString().replace("T", " ").slice(0, 19)}</td>
                    <td>{row.action}</td>
                    <td>{row.actor?.name ?? "System"}</td>
                    <td>{row.subject?.name ?? "-"}</td>
                    <td>{row.success ? "OK" : "Failed"}</td>
                    <td><code>{row.metadata ? JSON.stringify(row.metadata) : ""}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </section>
    </main>
  );
}
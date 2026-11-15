import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { AuditAction } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

type Props = { searchParams: Promise<{ action?: string }> };
const ACTIONS = Object.values(AuditAction) as string[];

type Row = Awaited<ReturnType<typeof loadRows>>[number];

function loadRows(filter?: AuditAction) {
  return prisma.auditLog.findMany({
    where: filter ? { action: filter } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      actor: { select: { name: true, email: true } },
      subject: { select: { name: true, email: true } },
    },
  });
}

// Everything worth reading, gathered into one object for the expandable cell.
function detailsOf(row: Row): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  if (row.entityType) out.entity = `${row.entityType}:${row.entityId ?? ""}`;
  if (row.before) out.before = row.before;
  if (row.after) out.after = row.after;
  if (row.metadata) out.metadata = row.metadata;
  if (row.ipAddress) out.ip = row.ipAddress;
  return Object.keys(out).length > 0 ? out : null;
}

export default async function AuditLogPage({ searchParams }: Props) {
  await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const { action } = await searchParams;
  const filter = action && ACTIONS.includes(action) ? (action as AuditAction) : undefined;
  const rows = await loadRows(filter);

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
              <p className="page-subtitle">Who did what, and when. Times are shown in UTC.</p>
            </div>
          </div>

          <section className="panel workflow-table-panel">
            <form className="toolbar-form" method="get">
              <select className="ds-select" name="action" defaultValue={filter ?? ""} aria-label="Filter by action">
                <option value="">All actions</option>
                {ACTIONS.map((a) => (
                  <option key={a} value={a}>{a.replaceAll("_", " ").toLowerCase()}</option>
                ))}
              </select>
              <button className="secondary-button" type="submit">Apply filter</button>
              {filter ? <Link className="text-link" href="/admin/audit">Clear</Link> : null}
              <Link
                className="secondary-button toolbar-end"
                href={`/admin/audit/export${filter ? `?action=${filter}` : ""}`}
                prefetch={false}
              >
                Export CSV
              </Link>
            </form>

            <div className="table-scroll" role="region" aria-label="Audit events" tabIndex={0}>
              <table className="directory-table audit-table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Action</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Subject</th>
                    <th scope="col">Result</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const details = detailsOf(row);
                    const iso = row.createdAt.toISOString();
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="employee-info">
                            <strong className="tabular">{iso.slice(0, 10)}</strong>
                            <small className="tabular">{iso.slice(11, 19)}</small>
                          </div>
                        </td>
                        <td>
                          <span className={`audit-action${row.success ? "" : " is-fail"}`}>{row.action}</span>
                        </td>
                        <td>
                          {row.actor ? (
                            <div className="employee-info">
                              <strong>{row.actor.name}</strong>
                              <small>{row.actor.email}</small>
                            </div>
                          ) : (
                            <span className="cv-muted">System</span>
                          )}
                        </td>
                        <td>
                          {row.subject ? (
                            <div className="employee-info">
                              <strong>{row.subject.name}</strong>
                              <small>{row.subject.email}</small>
                            </div>
                          ) : (
                            <span className="cv-muted">-</span>
                          )}
                        </td>
                        <td>
                          <span className={`status-pill ${row.success ? "status-active" : "status-rejected"}`}>
                            <i aria-hidden /> {row.success ? "OK" : "Failed"}
                          </span>
                        </td>
                        <td className="audit-cell-details">
                          {details ? (
                            <details className="audit-details">
                              <summary>View details</summary>
                              <pre>{JSON.stringify(details, null, 2)}</pre>
                            </details>
                          ) : (
                            <span className="cv-muted">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 ? (
                    <tr>
                      <td className="leave-empty" colSpan={6}>
                        <strong>No events found</strong>
                        <span>Try a different filter.</span>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>Showing <strong>{rows.length}</strong> of the latest 200 events</span>
              <span>CSV export includes up to 5,000</span>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
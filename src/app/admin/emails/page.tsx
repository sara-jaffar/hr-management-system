import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import type { EmailStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export const instant = false;

type Props = { searchParams: Promise<{ status?: string; template?: string; q?: string }> };
const STATUSES = ["SENT", "FAILED"] as const;

export default async function EmailsPage({ searchParams }: Props) {
  await requirePermission("email:view");
  const params = await searchParams;
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number]) ? (params.status as EmailStatus) : undefined;
  const template = params.template?.trim().slice(0, 60) || undefined;
  const query = params.q?.trim().slice(0, 120) || undefined;
  const rows = await prisma.emailLog.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(template ? { template: { contains: template, mode: "insensitive" } } : {}),
      ...(query ? { OR: [{ toEmail: { contains: query, mode: "insensitive" } }, { subject: { contains: query, mode: "insensitive" } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      toEmail: true,
      subject: true,
      template: true,
      provider: true,
      status: true,
      error: true,
      createdAt: true,
      sentBy: { select: { name: true, email: true } },
    },
  });

  return (
    <main className="app-shell">
      <AppSidebar activePage="emails" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Emails</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading"><div><p className="eyebrow">ADMINISTRATION</p><h1>Email log</h1><p className="page-subtitle">Delivery history for workspace emails.</p></div></div>
          <section className="panel workflow-table-panel">
            <form className="toolbar-form" method="get">
              <input className="ds-input" name="q" defaultValue={query} placeholder="Search recipient or subject" aria-label="Search recipient or subject" />
              <input className="ds-input" name="template" defaultValue={template} placeholder="Template" aria-label="Filter by template" />
              <select className="ds-select" name="status" defaultValue={status ?? ""} aria-label="Filter by status"><option value="">All statuses</option>{STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}</select>
              <button className="secondary-button" type="submit">Apply filters</button>
              {query || template || status ? <Link className="text-link" href="/admin/emails">Clear</Link> : null}
            </form>
            <div className="table-scroll" role="region" aria-label="Email log" tabIndex={0}>
              <table className="directory-table">
                <thead><tr><th scope="col">Recipient</th><th scope="col">Subject</th><th scope="col">Template</th><th scope="col">Status</th><th scope="col">Sent by</th><th scope="col">Time</th></tr></thead>
                <tbody>
                  {rows.map((row) => <tr key={row.id}><th scope="row">{row.toEmail}</th><td>{row.subject}</td><td>{row.template}</td><td><span className={`status-pill status-${row.status.toLowerCase()}`}>{row.status}</span>{row.error ? <small title={row.error}>{row.error}</small> : null}</td><td>{row.sentBy ? <><strong>{row.sentBy.name}</strong><small>{row.sentBy.email}</small></> : "System"}</td><td className="tabular">{row.createdAt.toISOString().replace("T", " ").slice(0, 16)} UTC</td></tr>)}
                  {rows.length === 0 ? <tr><td className="leave-empty" colSpan={6}><strong>No email log entries</strong><span>Sent and failed emails will appear here.</span></td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="table-footer"><span><strong>{rows.length}</strong> email{rows.length === 1 ? "" : "s"}</span></div>
          </section>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { JobFormDialog } from "@/components/job-form-dialog";
import { requirePermission } from "@/lib/auth-authorization";
import { JOB_STATUS_CLASS, JOB_STATUS_LABEL } from "@/lib/recruitment-labels";
import { getMyDepartmentOption, listMyJobRequests } from "@/lib/recruitment-queries";

export const instant = false;

export default async function JobRequestsPage() {
  await requirePermission("recruitment:request");
  const [requests, department] = await Promise.all([listMyJobRequests(), getMyDepartmentOption()]);

  return (
    <main className="app-shell">
      <AppSidebar activePage="job-requests" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Job requests</strong></div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">RECRUITMENT</p>
              <h1>Job requests</h1>
              <p className="page-subtitle">Ask HR to open a position in your department. HR approves it before any CVs are reviewed.</p>
            </div>
            {department ? (
              <div className="job-actions">
                <JobFormDialog request departments={[department]} />
              </div>
            ) : null}
          </div>

          {!department ? (
            <p className="closed-note" role="note">
              You are not set as the manager of a department yet, so you cannot request jobs. Ask HR to assign you.
            </p>
          ) : null}

          <section className="panel workflow-table-panel" aria-labelledby="my-requests">
            <h2 id="my-requests" className="sr-only">Your requests</h2>
            <div className="table-scroll" role="region" aria-label="Your job requests" tabIndex={0}>
              <table className="directory-table">
                <thead>
                  <tr>
                    <th scope="col">Job</th>
                    <th scope="col">Openings</th>
                    <th scope="col">Requested</th>
                    <th scope="col">Status</th>
                    <th scope="col">HR note</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">{r.title}</th>
                      <td className="tabular">{r.headcount}</td>
                      <td className="tabular">{r.createdAt.toISOString().slice(0, 10)}</td>
                      <td>
                        <span className={`jd-status ${JOB_STATUS_CLASS[r.status]}`}>
                          <i aria-hidden /> {JOB_STATUS_LABEL[r.status]}
                        </span>
                      </td>
                      <td>{r.status === "REJECTED" ? (r.rejectionReason ?? "No reason recorded") : "-"}</td>
                    </tr>
                  ))}
                  {requests.length === 0 ? (
                    <tr>
                      <td className="leave-empty" colSpan={5}>
                        <strong>No requests yet</strong>
                        <span>Use &quot;Request a job&quot; to send your first one to HR.</span>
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
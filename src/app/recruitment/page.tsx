import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { CvUploadPanel } from "@/components/cv-upload-panel";
import { JobCard } from "@/components/job-card";
import { JobFormDialog } from "@/components/job-form-dialog";
import { JobRequestQueue } from "@/components/job-request-queue";
import { RefreshMatchesButton } from "@/components/refresh-matches-button";
import { requirePermission } from "@/lib/auth-authorization";
import { hasPermission } from "@/lib/permissions";
import { listDepartmentOptions, listJobs } from "@/lib/recruitment-queries";

export const instant = false;

export default async function RecruitmentPage() {
  const session = await requirePermission("recruitment:view");
  const canManage = hasPermission(session.user.role, "recruitment:manage");
  const [jobs, departments] = await Promise.all([
    listJobs(),
    canManage ? listDepartmentOptions() : Promise.resolve([]),
  ]);

  const requests = jobs.filter((j) => j.status === "REQUESTED");
  const active = jobs.filter((j) => j.status === "OPEN" || j.status === "CLOSED");
  const rejected = jobs.filter((j) => j.status === "REJECTED");

  return (
    <main className="app-shell">
      <AppSidebar activePage="recruitment" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Jobs</strong></div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">RECRUITMENT</p>
              <h1>Jobs</h1>
              <p className="page-subtitle">Approve job requests, upload CVs, and see how well each candidate matches.</p>
            </div>
            {canManage ? (
              <div className="job-actions">
                <RefreshMatchesButton />
                <JobFormDialog departments={departments} />
              </div>
            ) : null}
          </div>

          {canManage && requests.length > 0 ? <JobRequestQueue requests={requests} /> : null}

          {canManage ? <CvUploadPanel /> : null}

          {active.length === 0 ? (
            <section className="panel">
              <p className="leave-empty">
                <strong>No open jobs yet</strong>
                <span>Create a job or approve a manager&apos;s request, then upload CVs to see matches.</span>
              </p>
            </section>
          ) : (
            <section className="job-grid">
              {active.map((job) => <JobCard key={job.id} job={job} />)}
            </section>
          )}

          {rejected.length > 0 ? (
            <details className="rq-panel rq-rejected">
              <summary>Rejected requests ({rejected.length})</summary>
              <ul className="rq-list">
                {rejected.map((j) => (
                  <li className="rq-item" key={j.id}>
                    <div className="rq-main">
                      <Link className="rq-title" href={`/recruitment/${j.id}`}>{j.title}</Link>
                      <p className="rq-meta">{j.departmentName ?? "No department"} · {j.rejectionReason ?? "No reason recorded"}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </section>
    </main>
  );
}
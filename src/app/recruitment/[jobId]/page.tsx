import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { CandidateTable } from "@/components/candidate-table";
import { CvUploadPanel } from "@/components/cv-upload-panel";
import { JobActions } from "@/components/job-actions";
import { requirePermission } from "@/lib/auth-authorization";
import { hasPermission } from "@/lib/permissions";
import { getJobDetail } from "@/lib/recruitment-queries";

export const instant = false;

export default async function JobDetailPage({ params }: { params: Promise<{ jobId: string }> }) {
  const session = await requirePermission("recruitment:view");
  const canManage = hasPermission(session.user.role, "recruitment:manage");
  const { jobId } = await params;
  const job = await getJobDetail(jobId);
  if (!job) notFound();

  const isClosed = job.status === "CLOSED";

  return (
    <main className="app-shell">
      <AppSidebar activePage="recruitment" />
      <section className="main-area">
        <header className="topbar">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider" aria-hidden="true">/</span>
            <Link href="/recruitment">Jobs</Link>
            <span className="breadcrumb-divider" aria-hidden="true">/</span>
            <strong aria-current="page">{job.title}</strong>
          </nav>
        </header>

        <div className="page-content workflow-page">
          <Link className="back-link" href="/recruitment">
            <svg aria-hidden width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4 6 10l6 6" />
            </svg>
            All jobs
          </Link>

          <section className="jd-card" aria-labelledby="job-title">
            <div className="jd-top">
              <div className="jd-main">
                <div className="jd-meta">
                  <span className={`jd-status ${isClosed ? "is-closed" : "is-open"}`}>
                    <i aria-hidden /> {isClosed ? "Closed" : "Open"}
                  </span>
                  <span className="jd-meta-text">
                    {job.rows.length} {job.rows.length === 1 ? "candidate" : "candidates"}
                  </span>
                </div>
                <h1 id="job-title">{job.title}</h1>
                {job.description ? <p className="jd-desc">{job.description}</p> : null}
              </div>
              {canManage ? <JobActions job={job} /> : null}
            </div>

            <dl className="jd-reqs">
              <div className="jd-req">
                <dt>Required skills</dt>
                <dd>
                  {job.requiredSkills.length > 0 ? (
                    <ul className="chip-row">
                      {job.requiredSkills.map((s) => <li className="chip" key={s}>{s}</li>)}
                    </ul>
                  ) : (
                    <span className="jd-none">None listed</span>
                  )}
                </dd>
              </div>
              <div className="jd-req">
                <dt>Nice to have</dt>
                <dd>
                  {job.niceToHave.length > 0 ? (
                    <ul className="chip-row">
                      {job.niceToHave.map((s) => <li className="chip chip-soft" key={s}>{s}</li>)}
                    </ul>
                  ) : (
                    <span className="jd-none">None listed</span>
                  )}
                </dd>
              </div>
              <div className="jd-req">
                <dt>Experience</dt>
                <dd>
                  <span className="jd-exp">
                    {job.minYears > 0 ? `${job.minYears}+ years` : "No minimum"}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          {isClosed ? (
            <p className="closed-note" role="note">
              This job is closed. New uploads are not matched against it. Reopen it to accept CVs again.
            </p>
          ) : canManage ? (
            <CvUploadPanel focusJobId={job.id} />
          ) : null}

          <CandidateTable rows={job.rows} canManage={canManage} jobId={job.id} />
        </div>
      </section>
    </main>
  );
}
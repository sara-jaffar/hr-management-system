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

  return (
    <main className="app-shell">
      <AppSidebar activePage="recruitment" />
      <section className="main-area">
        <header className="topbar">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Workspace</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <Link href="/recruitment">Jobs</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <strong aria-current="page">{job.title}</strong>
          </nav>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">JOB{job.status === "CLOSED" ? " · CLOSED" : ""}</p>
              <h1>{job.title}</h1>
              {job.description ? <p className="page-subtitle">{job.description}</p> : null}
              <ul className="chip-row" aria-label="Job requirements">
                {job.requiredSkills.map((s) => <li className="chip" key={s}>{s}</li>)}
                {job.niceToHave.map((s) => <li className="chip chip-soft" key={s}>{s} (nice to have)</li>)}
                <li className="chip chip-soft">{job.minYears > 0 ? `${job.minYears}+ years` : "No minimum experience"}</li>
              </ul>
            </div>
            {canManage ? <JobActions job={job} /> : null}
          </div>

          {job.status === "CLOSED" ? (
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
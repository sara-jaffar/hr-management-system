import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { CvUploadPanel } from "@/components/cv-upload-panel";
import { JobCard } from "@/components/job-card";
import { JobFormDialog } from "@/components/job-form-dialog";
import { requirePermission } from "@/lib/auth-authorization";
import { hasPermission } from "@/lib/permissions";
import { listJobs } from "@/lib/recruitment-queries";
import { RefreshMatchesButton } from "@/components/refresh-matches-button";

export const instant = false;

export default async function RecruitmentPage() {
  const session = await requirePermission("recruitment:view");
  const canManage = hasPermission(session.user.role, "recruitment:manage");
  const jobs = await listJobs();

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
              <p className="page-subtitle">Post openings, upload CVs, and see how well each candidate matches.</p>
            </div>
              {canManage ? (
                <div className="job-actions">
                  <RefreshMatchesButton />
                  <JobFormDialog />
                </div>
              ) : null}
          </div>

          {canManage ? <CvUploadPanel /> : null}

          {jobs.length === 0 ? (
            <section className="panel"><p className="leave-empty"><strong>No jobs yet</strong><span>Create your first job, then upload CVs to see matches.</span></p></section>
          ) : (
            <section className="job-grid">
              {jobs.map((job) => <JobCard key={job.id} job={job} />)}
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
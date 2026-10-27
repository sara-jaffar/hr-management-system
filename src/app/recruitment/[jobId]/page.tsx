import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { CandidateActions } from "@/components/candidate-actions";
import { CvUploadPanel } from "@/components/cv-upload-panel";
import { JobActions } from "@/components/job-actions";
import { requirePermission } from "@/lib/auth-authorization";
import { hasPermission } from "@/lib/permissions";
import { getJobDetail } from "@/lib/recruitment-queries";

export const instant = false;

function band(score: number) {
  if (score >= 75) return { label: "Strong", className: "status-approved" };
  if (score >= 50) return { label: "Possible", className: "status-pending" };
  return { label: "Weak", className: "status-rejected" };
}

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
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span>
            <Link href="/recruitment">Jobs</Link><span className="breadcrumb-divider">/</span>
            <strong>{job.title}</strong>
          </div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">JOB{job.status === "CLOSED" ? " · CLOSED" : ""}</p>
              <h1>{job.title}</h1>
              {job.description ? <p className="page-subtitle">{job.description}</p> : null}
              <div className="chip-row">
                {job.requiredSkills.map((s) => <span className="chip" key={s}>{s}</span>)}
                {job.niceToHave.map((s) => <span className="chip chip-soft" key={s}>{s} (nice to have)</span>)}
                <span className="chip chip-soft">{job.minYears}+ years</span>
              </div>
            </div>
            {canManage ? <JobActions job={job} /> : null}
          </div>

          {job.status === "CLOSED" ? (
            <p className="closed-note">This job is closed. New uploads are not matched against it. Reopen it to accept CVs again.</p>
          ) : canManage ? (
            <CvUploadPanel focusJobId={job.id} />
          ) : null}

          <section className="panel workflow-table-panel">
            <div className="workflow-table-toolbar">
              <div>
                <p className="eyebrow">CANDIDATES</p>
                <h2>Ranked by match</h2>
                <p>{job.rows.length} candidate{job.rows.length === 1 ? "" : "s"} · AI-assisted ranking, not a hiring decision</p>
              </div>
            </div>
            <div className="table-scroll">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>#</th><th>Candidate</th><th>Match</th><th>Matched skills</th>
                    <th>Missing</th><th>Experience</th><th>Summary</th><th>CV</th>
                  </tr>
                </thead>
                <tbody>
                  {job.rows.map((row, index) => {
                    const b = band(row.score);
                    return (
                      <tr key={row.candidateId}>
                        <td>{index + 1}</td>
                        <td><strong>{row.fileName}</strong></td>
                        <td>
                          <div className="match-cell">
                            <strong>{row.score}%</strong>
                            <div className="match-bar"><span style={{ width: `${row.score}%` }} /></div>
                            <span className={`status-pill ${b.className}`}>{b.label}</span>
                          </div>
                        </td>
                        <td><div className="chip-row">{row.matched.map((s) => <span className="chip" key={s}>{s}</span>)}</div></td>
                        <td><div className="chip-row">{row.missing.map((s) => <span className="chip chip-missing" key={s}>{s}</span>)}</div></td>
                        <td className="tabular">{row.years} yrs</td>
                        <td><span className="reason-truncate" title={row.summary}>{row.summary}</span></td>
                        <td><CandidateActions candidateId={row.candidateId} hasFile={row.hasFile} canManage={canManage} /></td>
                      </tr>
                    );
                  })}
                  {job.rows.length === 0 ? (
                    <tr><td className="leave-empty" colSpan={8}><strong>No candidates yet</strong><span>Upload CVs above to see ranked matches.</span></td></tr>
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
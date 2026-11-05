import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { LocalDateTime } from "@/components/local-date-time";
import { requirePermission } from "@/lib/auth-authorization";
import { INTERVIEW_STATUS_CLASS, interviewStatusLabel, MODE_LABEL } from "@/lib/recruitment-labels";
import { listMyInterviews, type MyInterviewRow } from "@/lib/recruitment-interviews";

export const instant = false;

function InterviewTable({ rows, empty }: { rows: MyInterviewRow[]; empty: string }) {
  return (
    <div className="table-scroll" role="region" aria-label="Interviews" tabIndex={0}>
      <table className="directory-table">
        <thead>
          <tr>
            <th scope="col">Candidate</th>
            <th scope="col">Job</th>
            <th scope="col">When</th>
            <th scope="col">Format</th>
            <th scope="col">Status</th>
            <th scope="col"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.candidateName}</th>
              <td>{r.jobTitle}</td>
              <td><LocalDateTime iso={r.scheduledAt} /></td>
              <td>{MODE_LABEL[r.mode]} · {r.durationMin} min</td>
              <td><span className={`status-pill ${INTERVIEW_STATUS_CLASS[r.status]}`}>{interviewStatusLabel(r.status, r.scheduledAt)}</span></td>
              <td>
                <Link className="table-action-link" href={`/recruitment/interviews/${r.id}`}>
                  {r.status === "SCHEDULED" ? "Interview workspace" : "View"}
                </Link>
              </td>
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td className="leave-empty" colSpan={6}><strong>{empty}</strong></td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export default async function MyInterviewsPage() {
  await requirePermission("recruitment:interview");
  const all = await listMyInterviews();
  const now = new Date();
  const upcoming = all.filter((r) => r.status === "SCHEDULED" && new Date(r.scheduledAt).getTime() <= now.getTime());
  const waiting = all.filter((r) => r.status === "SCHEDULED" && new Date(r.scheduledAt).getTime() > now.getTime());
  const past = all.filter((r) => r.status !== "SCHEDULED").reverse();

  return (
    <main className="app-shell">
      <AppSidebar activePage="interviews" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>My interviews</strong></div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading interview-page-heading">
            <div>
              <p className="eyebrow">RECRUITMENT</p>
              <h1>My interviews</h1>
              <p className="page-subtitle">Candidates HR assigned to you. Open one to see their profile and match, then leave your feedback.</p>
            </div>
          </div>

          <section className="panel workflow-table-panel interview-table-panel" aria-labelledby="upcoming-heading">
            <div className="panel-heading">
              <div>
                <h2 id="upcoming-heading">Waiting for your feedback</h2>
                <p>{upcoming.length === 0 ? "You have no interviews requiring feedback." : `${upcoming.length} interview${upcoming.length === 1 ? "" : "s"} ready for your review.`}</p>
              </div>
              <span className="status-pill status-pending">{upcoming.length}</span>
            </div>
            <InterviewTable rows={upcoming} empty="Nothing waiting for you." />
          </section>

          <section className="panel workflow-table-panel interview-table-panel" aria-labelledby="waiting-heading">
            <div className="panel-heading">
              <div>
                <h2 id="waiting-heading">Waiting for interview</h2>
                <p>These interviews will become ready for feedback when their scheduled time arrives.</p>
              </div>
              <span className="status-pill status-inactive">{waiting.length}</span>
            </div>
            <InterviewTable rows={waiting} empty="No upcoming interviews." />
          </section>

          <section className="panel workflow-table-panel interview-table-panel" aria-labelledby="past-heading">
            <div className="panel-heading">
              <div>
                <h2 id="past-heading">Past interviews</h2>
                <p>Review completed, cancelled, and missed interviews.</p>
              </div>
              <span className="status-pill status-inactive">{past.length}</span>
            </div>
            <InterviewTable rows={past} empty="No past interviews yet." />
          </section>
        </div>
      </section>
    </main>
  );
}
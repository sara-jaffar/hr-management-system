import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { requirePermission } from "@/lib/auth-authorization";
import { listMyReviews } from "@/lib/recruitment-interviews";
import { PROCESS_STEP_STATUS_CLASS, REVIEW_STATE_CLASS, needsAction, processState, processStepLabel, reviewStateLabel } from "@/lib/recruitment-process";
import { BAND_LABEL } from "@/lib/score";

export const instant = false;

export default async function ReviewListPage() {
  const session = await requirePermission("recruitment:review");
  const isHr = session.user.role === "HR_ADMIN";
  const rows = await listMyReviews();
  const waiting = rows.filter((r) => needsAction(r.state)).length;
  // Things that need the manager first, then newest activity.
  const sorted = [...rows].sort(
    (a, b) => Number(needsAction(b.state)) - Number(needsAction(a.state)) || b.updatedAt.localeCompare(a.updatedAt),
  );

  return (
    <main className="app-shell">
      <AppSidebar activePage="review" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Candidates</strong></div>
        </header>
        <div className="page-content workflow-page">
          <div className="workflow-heading">
            <div>
              <p className="eyebrow">RECRUITMENT</p>
              <h1>{isHr ? "Candidate pipeline" : "Candidates for your department"}</h1>
              <p className="page-subtitle">
                {isHr
                  ? "Track shortlisted candidates across open jobs, review manager decisions, and coordinate interviews through to hiring."
                  : "HR shortlists candidates for your open jobs. Review each one, then pass or propose interview times. HR confirms the time with the candidate."}
              </p>
            </div>
          </div>

          {waiting > 0 ? (
            <p className="rv-banner is-warn" role="status">
              {isHr
                ? `${waiting} ${waiting === 1 ? "candidate is" : "candidates are"} waiting for recruitment action.`
                : `${waiting} ${waiting === 1 ? "candidate needs" : "candidates need"} your answer.`}
            </p>
          ) : null}

          <section className="panel workflow-table-panel" aria-labelledby="review-heading">
            <h2 id="review-heading" className="sr-only">Candidates</h2>
            <div className="table-scroll" role="region" aria-label="Candidates for your department" tabIndex={0}>
              <table className="directory-table">
                <thead>
                  <tr>
                    <th scope="col">Candidate</th>
                    <th scope="col">Job</th>
                    <th scope="col">Match</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.matchId}>
                      <th scope="row">{r.candidateName}</th>
                      <td>{r.jobTitle}</td>
                      <td><span className={`status-pill band-pill-${r.band}`}>{r.score}% · {BAND_LABEL[r.band]}</span></td>
                      {(() => {
                        const progress = processState(r.stage, r.decision);
                        const useExactReviewStatus =
                          r.stage === "SHORTLISTED" ||
                          r.state === "INTERVIEW";
                        const label = useExactReviewStatus
                          ? reviewStateLabel(r.state, isHr ? "hr" : "manager")
                          : progress
                            ? processStepLabel(progress.active, isHr ? "hr" : "manager")
                            : reviewStateLabel(r.state, isHr ? "hr" : "manager");
                        const statusClass = useExactReviewStatus
                          ? REVIEW_STATE_CLASS[r.state]
                          : progress
                            ? progress.tone === "declined" ? "status-rejected" : PROCESS_STEP_STATUS_CLASS[progress.active]
                            : REVIEW_STATE_CLASS[r.state];
                        return <td><span className={`status-pill ${statusClass}`}>{label}</span></td>;
                      })()}
                      <td>
                        <Link className="table-action-link" href={`/recruitment/review/${r.matchId}`}>
                          {needsAction(r.state) ? "Review" : "View"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {sorted.length === 0 ? (
                    <tr>
                      <td className="leave-empty" colSpan={5}>
                        <strong>No candidates yet</strong>
                        <span>{isHr ? "Shortlisted candidates from your open jobs will appear here." : "When HR shortlists candidates for your department&apos;s jobs, they appear here."}</span>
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
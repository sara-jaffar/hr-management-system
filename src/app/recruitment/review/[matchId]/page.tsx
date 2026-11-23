import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { CandidateActions } from "@/components/candidate-actions";
import { CandidateStageActions } from "@/components/candidate-stage-actions";
import { HirePanel } from "@/components/hire-panel";
import { InterviewPanel } from "@/components/interview-panel";
import { LocalDateTime } from "@/components/local-date-time";
import { ManagerReviewPanel } from "@/components/manager-review-panel";
import { ProcessSteps } from "@/components/process-steps";
import { ReviewDecisionForm } from "@/components/review-decision-form";
import { HrSlotPicker } from "@/components/hr-slot-picker";
import { requirePermission } from "@/lib/auth-authorization";
import { hasPermission } from "@/lib/permissions";
import { getPipelinePanel, getReviewDetail } from "@/lib/recruitment-interviews";
import { MODE_LABEL } from "@/lib/recruitment-labels";
import { PROCESS_STEP_STATUS_CLASS, processState, processStepLabel, reviewStateLabel, REVIEW_STATE_CLASS } from "@/lib/recruitment-process";
import { BAND_LABEL } from "@/lib/score";

export const instant = false;

const TONE_MARK = { positive: "✓", neutral: "•", negative: "✕" } as const;
const TONE_TEXT = { positive: "Positive", neutral: "Note", negative: "Concern" } as const;

export default async function ReviewDetailPage({ params }: { params: Promise<{ matchId: string }> }) {
  const session = await requirePermission("recruitment:review");
  const isHr = session.user.role === "HR_ADMIN";
  const canManage = hasPermission(session.user.role, "recruitment:manage");
  const { matchId } = await params;
  const detail = await getReviewDetail(matchId);
  if (!detail) notFound();
  const pipeline = isHr ? await getPipelinePanel(matchId, detail.job.id) : null;

  const { candidate, job, state, slots, interview } = detail;
  const { profile, breakdown } = candidate;
  const found = breakdown.skills.filter((s) => s.status === "exact" || s.status === "related");
  const missing = breakdown.skills.filter((s) => s.status !== "exact" && s.status !== "related");
  const progress = processState(detail.stage, detail.decision);
  const viewer = isHr ? "hr" : "manager";
  const useExactReviewStatus =
    detail.stage === "SHORTLISTED" ||
    state === "NEEDS_DECISION" ||
    state === "NEEDS_TIMES" ||
    state === "WAITING_HR" ||
    state === "INTERVIEW";
  const processLabel = state === "INTERVIEW" && interview?.status === "COMPLETED"
    ? "Interview completed"
    : state === "INTERVIEW" && interview?.status === "CANCELLED"
      ? "Interview cancelled"
      : state === "INTERVIEW" && interview?.status === "NO_SHOW"
        ? "Candidate no-show"
        : useExactReviewStatus
          ? reviewStateLabel(state, viewer)
    : progress
      ? processStepLabel(progress.active, viewer)
      : reviewStateLabel(state, viewer);
  const processStatusClass = state === "INTERVIEW" && (interview?.status === "CANCELLED" || interview?.status === "NO_SHOW")
    ? "status-rejected"
    : state === "INTERVIEW" && interview?.status === "COMPLETED"
      ? "status-approved"
      : useExactReviewStatus
        ? REVIEW_STATE_CLASS[state]
    : progress
      ? progress.tone === "declined"
        ? "status-rejected"
        : PROCESS_STEP_STATUS_CLASS[progress.active]
      : REVIEW_STATE_CLASS[state];

  return (
    <main className="app-shell">
      <AppSidebar activePage="review" />
      <section className="main-area">
        <header className="topbar">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Workspace</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <Link href="/recruitment/review">Candidates</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <strong aria-current="page">{candidate.displayName}</strong>
          </nav>
        </header>

        <div className="page-content workflow-page">
          <Link className="back-link" href="/recruitment/review">
            <span aria-hidden="true">←</span> All candidates
          </Link>

          <header className="panel candidate-hero">
            <div className="candidate-hero-top">
              <div className="candidate-identity">
                <p className="eyebrow">CANDIDATE · {job.title.toUpperCase()}</p>
                <h1>{candidate.displayName}</h1>
                {profile.headline ? <p className="dialog-sub">{profile.headline}</p> : null}
                {candidate.displayName !== candidate.fileName ? <p className="dialog-sub">File: {candidate.fileName}</p> : null}
                <div className="candidate-status-row">
                  <span className={`status-pill ${processStatusClass}`}>{processLabel}</span>
                </div>
              </div>
              <div className={`candidate-score candidate-score-${candidate.band}`}>
                <strong aria-label={`Match score ${candidate.score} percent`}>{candidate.score}%</strong>
                <span className={`status-pill band-pill-${candidate.band}`}>{BAND_LABEL[candidate.band]} match</span>
                <small>Resume match</small>
              </div>
            </div>
            <div className="no-print candidate-action-bar">
              <div className="candidate-file-actions" aria-label="Candidate file actions">
                <CandidateActions
                  candidateId={candidate.candidateId}
                  name={candidate.displayName}
                  hasFile={candidate.hasFile}
                  canManage={canManage}
                  cvHref={`/recruitment/review/${detail.matchId}/cv`}
                  downloadHref={`/recruitment/review/${detail.matchId}/cv?download=1`}
                  interviewHref={state === "INTERVIEW" && interview?.mine ? `/recruitment/interviews/${interview.id}` : undefined}
                  afterDeleteHref="/recruitment/review"
                />
              </div>
              {canManage ? (
                <div className="candidate-stage-actions" aria-label="Candidate stage actions">
                  <CandidateStageActions
                    matchId={detail.matchId}
                    stage={detail.stage}
                    name={candidate.displayName}
                    jobOpen={job.status === "OPEN"}
                  />
                </div>
              ) : null}
            </div>
          </header>

          {progress ? <ProcessSteps state={progress} viewer={viewer} /> : null}

          {isHr && pipeline ? (
            <>
              <ManagerReviewPanel
                matchId={detail.matchId}
                stage={detail.stage}
                candidateName={candidate.displayName}
                review={pipeline.review}
              />
              {(pipeline.interviews.length > 0 || ["SHORTLISTED", "INTERVIEWING", "OFFERED", "HIRED"].includes(detail.stage)) ? (
                <InterviewPanel
                  matchId={detail.matchId}
                  stage={detail.stage}
                  candidateName={candidate.displayName}
                  candidateEmail={profile.contact.email}
                  jobTitle={job.title}
                  interviews={pipeline.interviews}
                  interviewerOptions={pipeline.interviewerOptions}
                  defaultInterviewerId={pipeline.defaultInterviewerId}
                />
              ) : null}
              {detail.stage === "OFFERED" || detail.stage === "HIRED" ? (
                <HirePanel
                  matchId={detail.matchId}
                  stage={detail.stage}
                  jobTitle={job.title}
                  defaultName={candidate.displayName}
                  defaultEmail={profile.contact.email ?? ""}
                  headcount={pipeline.headcount}
                  hiredCount={pipeline.hiredCount}
                  hiredUser={pipeline.hiredUser}
                  placement={pipeline.placement}
                />
              ) : null}
            </>
          ) : null}

          {!isHr ? <section className="panel rv-panel" aria-labelledby="decision-heading">
            <h2 id="decision-heading">{isHr ? "Recruitment status" : "Your decision"}</h2>

            {state === "NEEDS_DECISION" && !isHr ? (
              <>
                <p className="dialog-sub">HR shortlisted this candidate for {job.title}. Would you like to interview them?</p>
                <ReviewDecisionForm matchId={detail.matchId} />
              </>
            ) : null}
            {state === "NEEDS_DECISION" && isHr ? (
              <p className="dialog-sub">This candidate is shortlisted and waiting for the department manager&apos;s decision.</p>
            ) : null}

            {state === "NEEDS_TIMES" && !isHr ? (
              <>
                <p className="rv-banner is-warn">
                  HR needs new times{detail.scheduleNote ? `: ${detail.scheduleNote}` : "."}
                </p>
                <ReviewDecisionForm matchId={detail.matchId} defaultChoice="INTERESTED" />
              </>
            ) : null}
            {state === "NEEDS_TIMES" && isHr ? (
              <p className="dialog-sub">The manager has asked for new interview times. Coordinate availability, then update the candidate from the recruitment pipeline.</p>
            ) : null}

            {state === "WAITING_HR" ? (
              <>
                <p className="dialog-sub">
                  {isHr
                    ? "The manager proposed these times. Contact the candidate, confirm one, and complete the booking from the recruitment pipeline."
                    : "You proposed these times. HR will call the candidate and confirm the one they accept. You will find the interview under My interviews once it is booked."}
                </p>
                {isHr ? <HrSlotPicker slots={slots} /> : (
                  <ul className="rv-slots">
                    {slots.map((slot) => (
                      <li className="rv-slot" key={slot.id}>
                        <div className="rv-slot-main">
                          <strong><LocalDateTime iso={slot.startsAt} /></strong>
                          <span className="ip-meta">
                            {MODE_LABEL[slot.mode]} · {slot.durationMin} min{slot.locationOrLink ? ` · ${slot.locationOrLink}` : ""}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {!isHr ? (
                  <details className="rv-change">
                    <summary>Change my times or pass instead</summary>
                    <ReviewDecisionForm matchId={detail.matchId} />
                  </details>
                ) : null}
              </>
            ) : null}

            {state === "PASSED" ? (
              <>
                <p className="rv-banner is-danger">
                  {isHr ? "The department manager passed on this candidate." : `You passed on this candidate${detail.managerNote ? `: ${detail.managerNote}` : "."}`}
                </p>
                {!isHr ? <details className="rv-change">
                  <summary>Changed your mind?</summary>
                  <ReviewDecisionForm matchId={detail.matchId} defaultChoice="INTERESTED" />
                </details> : null}
              </>
            ) : null}

            {state === "INTERVIEW" && interview ? (
              <p className="dialog-sub">The interview is scheduled. Open the interview card above to view the booking and feedback.</p>
            ) : null}

            {state === "OFFERED" ? <p className="dialog-sub">{isHr ? "An offer has been made to this candidate." : "HR made an offer to this candidate."}</p> : null}
            {state === "HIRED" ? <p className="dialog-sub">This candidate was hired.</p> : null}
            {state === "CLOSED" ? <p className="dialog-sub">{isHr ? "This application is closed." : "HR closed this application."}</p> : null}
          </section> : null}

          <div className="candidate-layout">
            <div className="candidate-main">
              <section className="panel candidate-section" aria-labelledby="why-heading">
                <h2 id="why-heading">Why this score</h2>
                <p className="toolbar-note">AI-assisted ranking to support, not replace, your own judgement.</p>
                <ul className="reason-list">
                  {breakdown.reasons.map((reason, i) => (
                    <li key={i} className={`reason reason-${reason.tone}`}>
                      <span aria-hidden="true" className="reason-mark">{TONE_MARK[reason.tone]}</span>
                      <span className="sr-only">{TONE_TEXT[reason.tone]}: </span>
                      {reason.text}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="panel candidate-section" aria-labelledby="skills-heading">
                <h2 id="skills-heading">Skills for this job</h2>
                <p><strong>Found in the CV</strong></p>
                {found.length > 0 ? (
                  <ul className="chip-row">
                    {found.map((s) => <li className="chip" key={`${s.kind}-${s.skill}`}>{s.skill}</li>)}
                  </ul>
                ) : (
                  <p className="dialog-sub">None.</p>
                )}
                <p><strong>Not found (worth asking about)</strong></p>
                {missing.length > 0 ? (
                  <ul className="chip-row">
                    {missing.map((s) => <li className="chip chip-missing" key={`${s.kind}-${s.skill}`}>{s.skill}</li>)}
                  </ul>
                ) : (
                  <p className="dialog-sub">Nothing missing.</p>
                )}
              </section>

              <section className="panel candidate-section" aria-labelledby="experience-heading">
                <h2 id="experience-heading">
                  Experience: {breakdown.experienceYears} years{breakdown.experienceEstimated ? " (estimated)" : ""}
                </h2>
                {profile.experience.length > 0 ? (
                  <ol className="timeline">
                    {profile.experience.map((e, i) => (
                      <li key={i}>
                        <strong>{[e.title, e.company].filter(Boolean).join(" · ")}</strong>
                        <span>{e.start ?? "?"} – {e.end ?? "?"} · {e.kind}</span>
                        {e.summary ? <p>{e.summary}</p> : null}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="dialog-sub">No work history was found in this CV.</p>
                )}
              </section>
            </div>

            <aside className="candidate-side" aria-label="Candidate summary">
              {profile.summary ? (
                <section className="panel candidate-section" aria-labelledby="summary-heading">
                  <h2 id="summary-heading">AI summary</h2>
                  <p>{profile.summary}</p>
                </section>
              ) : null}
              {profile.education.length > 0 ? (
                <section className="panel candidate-section">
                  <h2>Education</h2>
                  <p>{profile.education.join("; ")}</p>
                </section>
              ) : null}
              {profile.languages.length > 0 ? (
                <section className="panel candidate-section">
                  <h2>Languages</h2>
                  <p>{profile.languages.join(", ")}</p>
                </section>
              ) : null}
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
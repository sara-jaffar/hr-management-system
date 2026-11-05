import Link from "next/link";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { InterviewFeedbackForm } from "@/components/interview-feedback-form";
import { LocalDateTime } from "@/components/local-date-time";
import { requirePermission } from "@/lib/auth-authorization";
import { getMyInterview } from "@/lib/recruitment-interviews";
import {
  INTERVIEW_STATUS_CLASS,
  INTERVIEW_STATUS_LABEL,
  interviewStatusLabel,
  MODE_LABEL,
  RECOMMENDATION_LABEL,
} from "@/lib/recruitment-labels";
import { BAND_LABEL } from "@/lib/score";

export const instant = false;

const TONE_MARK = { positive: "✓", neutral: "•", negative: "✕" } as const;
const TONE_TEXT = { positive: "Positive", neutral: "Note", negative: "Concern" } as const;

export default async function InterviewPage({ params }: { params: Promise<{ interviewId: string }> }) {
  await requirePermission("recruitment:interview");
  const { interviewId } = await params;
  const detail = await getMyInterview(interviewId);
  if (!detail) notFound();

  const { interview, job, candidate } = detail;
  const { profile, breakdown } = candidate;
  const found = breakdown.skills.filter((s) => s.status === "exact" || s.status === "related");
  const notFound_ = breakdown.skills.filter((s) => s.status !== "exact" && s.status !== "related");

  return (
    <main className="app-shell">
      <AppSidebar activePage="interviews" />
      <section className="main-area">
        <header className="topbar">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Workspace</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <Link href="/recruitment/interviews">My interviews</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <strong aria-current="page">{candidate.displayName}</strong>
          </nav>
        </header>

        <div className="page-content workflow-page">
          <Link className="back-link" href="/recruitment/interviews">
            <span aria-hidden="true">←</span> My interviews
          </Link>

          <header className="panel candidate-hero">
            <div className="candidate-hero-top">
              <div className="candidate-identity">
              <p className="eyebrow">INTERVIEW · {job.title.toUpperCase()}</p>
              <h1>{candidate.displayName}</h1>
              {profile.headline ? <p className="dialog-sub">{profile.headline}</p> : null}
              <p className="dialog-sub">
                <LocalDateTime iso={interview.scheduledAt} /> · {MODE_LABEL[interview.mode]} · {interview.durationMin} min
                {interview.locationOrLink ? ` · ${interview.locationOrLink}` : ""}
              </p>
              <div className="candidate-status-row">
                <span className={`status-pill ${INTERVIEW_STATUS_CLASS[interview.status]}`}>{interviewStatusLabel(interview.status, interview.scheduledAt)}</span>
                {candidate.hasFile ? (
                  <a className="cv-link cv-action-button" href={`/recruitment/interviews/${interview.id}/cv`} target="_blank" rel="noopener noreferrer">
                    Open CV
                  </a>
                ) : null}
              </div>
              </div>
              <div className={`candidate-score candidate-score-${candidate.band}`}>
              <strong aria-label={`Match score ${candidate.score} percent`}>{candidate.score}%</strong>
              <span className={`status-pill band-pill-${candidate.band}`}>{BAND_LABEL[candidate.band]} match</span>
              <small>Resume match</small>
              </div>
            </div>
          </header>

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
                {notFound_.length > 0 ? (
                  <ul className="chip-row">
                    {notFound_.map((s) => <li className="chip chip-missing" key={`${s.kind}-${s.skill}`}>{s.skill}</li>)}
                  </ul>
                ) : (
                  <p className="dialog-sub">Nothing missing.</p>
                )}
              </section>

              <section className="panel candidate-section" aria-labelledby="experience-heading">
                <h2 id="experience-heading">Experience: {breakdown.experienceYears} years{breakdown.experienceEstimated ? " (estimated)" : ""}</h2>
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

              <section className="panel candidate-section" aria-labelledby="feedback-heading">
                <h2 id="feedback-heading">Your feedback</h2>
                {interview.status === "SCHEDULED" ? (
                  <InterviewFeedbackForm interviewId={interview.id} scheduledAt={interview.scheduledAt} />
                ) : interview.status === "COMPLETED" ? (
                  <>
                    <p className="ip-meta">
                      Rating {interview.rating} of 5 · {interview.recommendation ? RECOMMENDATION_LABEL[interview.recommendation] : ""}
                    </p>
                    <p>{interview.feedback}</p>
                  </>
                ) : (
                  <p className="dialog-sub">This interview was {INTERVIEW_STATUS_LABEL[interview.status].toLowerCase()}. No feedback is needed.</p>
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
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
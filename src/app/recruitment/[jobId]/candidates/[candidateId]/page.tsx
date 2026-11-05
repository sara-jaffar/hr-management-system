import Link from "next/link";
import { FileText } from "lucide-react";
import { notFound } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { CandidateActions } from "@/components/candidate-actions";
import { CandidateStageActions } from "@/components/candidate-stage-actions";
import { requirePermission } from "@/lib/auth-authorization";
import { hasPermission } from "@/lib/permissions";
import { STAGE_CLASS, STAGE_LABEL } from "@/lib/recruitment-labels";
import { getCandidateDetail } from "@/lib/recruitment-queries";
import { BAND_LABEL, type Evidence, type SkillResult } from "@/lib/score";
import { HirePanel } from "@/components/hire-panel";
import { InterviewPanel } from "@/components/interview-panel";
import { getPipelinePanel } from "@/lib/recruitment-interviews";
import { ManagerReviewPanel } from "@/components/manager-review-panel";
import { ProcessSteps } from "@/components/process-steps";
import { PROCESS_STEPS, PROCESS_STEP_STATUS_CLASS, processState } from "@/lib/recruitment-process";

export const instant = false;

const EVIDENCE_LABEL: Record<Evidence, string> = {
  experience: "Work experience",
  project: "Project",
  education: "Education",
  listed: "Skills list only",
};
const TONE_MARK = { positive: "✓", neutral: "•", negative: "✕" } as const;
const TONE_TEXT = { positive: "Positive", neutral: "Note", negative: "Concern" } as const;

function resultText(s: SkillResult) {
  if (s.status === "exact") return "Found";
  if (s.status === "related") return `Related: ${s.via}`;
  return "Not found";
}

function linkLabel(url: string) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "") + (u.pathname !== "/" ? u.pathname.replace(/\/$/, "") : "");
  } catch {
    return url;
  }
}

export default async function CandidatePage({
  params,
}: {
  params: Promise<{ jobId: string; candidateId: string }>;
}) {
  const session = await requirePermission("recruitment:view");
  const canManage = hasPermission(session.user.role, "recruitment:manage");
  const { jobId, candidateId } = await params;
  const detail = await getCandidateDetail(jobId, candidateId);
  if (!detail) notFound();

  const { job, row, history, otherJobs } = detail;
  const { profile, breakdown } = row;
  const panel = canManage ? await getPipelinePanel(row.matchId, job.id) : null;
  const showInterviews =
    panel !== null &&
    (["SHORTLISTED", "INTERVIEWING", "OFFERED", "HIRED"].includes(row.stage) || panel.interviews.length > 0);
  const progress = processState(
    row.stage,
    panel?.review.decision ?? null,
    panel ? panel.review.managerName !== null : true,
  );
  const processLabel = progress ? PROCESS_STEPS[progress.active] : STAGE_LABEL[row.stage];
  const processStatusClass = progress
    ? progress.tone === "declined"
      ? "status-rejected"
      : PROCESS_STEP_STATUS_CLASS[progress.active]
    : STAGE_CLASS[row.stage];
  const contact = profile.contact;
  const hasContact = Boolean(contact.email || contact.phone || contact.location || contact.links.length > 0);

  return (
    <main className="app-shell">
      <AppSidebar activePage="recruitment" />
      <section className="main-area">
        <header className="topbar">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Workspace</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <Link href="/recruitment">Jobs</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <Link href={`/recruitment/${job.id}`}>{job.title}</Link><span className="breadcrumb-divider" aria-hidden="true">/</span>
            <strong aria-current="page">{row.displayName}</strong>
          </nav>
        </header>

        <div className="page-content workflow-page">
          <Link className="back-link no-print" href={`/recruitment/${job.id}`}>
            <span aria-hidden="true">←</span> Back to {job.title}
          </Link>

          <header className="panel candidate-hero">
            <div className="candidate-hero-top">
              <div className="candidate-identity">
                <p className="eyebrow">CANDIDATE · {job.title.toUpperCase()}</p>
                <h1>{row.displayName}</h1>
                {profile.headline ? <p className="dialog-sub">{profile.headline}</p> : null}
                <div className="candidate-status-row">
                  <span className={`status-pill ${processStatusClass}`}>{processLabel}</span>
                  {row.hasFile ? (
                    <a className="cv-link cv-action-button" href={`/recruitment/cv/${row.candidateId}`} target="_blank" rel="noopener noreferrer">
                      <FileText aria-hidden="true" size={15} /> Open CV
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="dialog-score">
                <strong aria-label={`Match score ${row.score} percent`}>{row.score}%</strong>
                <span className={`status-pill band-pill-${row.band}`}>{BAND_LABEL[row.band]} match</span>
              </div>
            </div>
            <div className="no-print candidate-action-bar">
              <div className="candidate-file-actions" aria-label="Candidate file actions">
                <CandidateActions
                  candidateId={row.candidateId}
                  name={row.displayName}
                  hasFile={row.hasFile}
                  canManage={canManage}
                  needsReanalysis={row.needsReanalysis}
                  afterDeleteHref={`/recruitment/${job.id}`}
                  showFileActions={false}
                />
              </div>
              {canManage ? (
                <div className="candidate-stage-actions" aria-label="Candidate stage actions">
                  <CandidateStageActions
                    matchId={row.matchId}
                    stage={row.stage}
                    name={row.displayName}
                    jobOpen={job.status === "OPEN"}
                  />
                </div>
              ) : null}
            </div>
          </header>

          {breakdown.lowConfidence ? (
            <p className="dialog-warning" role="note">
              Low confidence: little readable text was found in this CV. Review the original file before relying on this score.
            </p>
          ) : null}
          {row.needsReanalysis ? (
            <p className="closed-note" role="note">
              This candidate was analyzed with an older version. Use &quot;Upgrade analysis&quot; to add contact details, skill evidence and dated experience.
            </p>
          ) : null}

          {progress ? <ProcessSteps state={progress} /> : null}

          {panel ? (
            <ManagerReviewPanel
              matchId={row.matchId}
              stage={row.stage}
              candidateName={row.displayName}
              review={panel.review}
            />
          ) : null}

          {panel && showInterviews ? (
            <InterviewPanel
              matchId={row.matchId}
              stage={row.stage}
              candidateName={row.displayName}
              candidateEmail={contact.email}
              jobTitle={job.title}
              interviews={panel.interviews}
              interviewerOptions={panel.interviewerOptions}
              defaultInterviewerId={panel.defaultInterviewerId}
            />
          ) : null}

          {panel && (row.stage === "OFFERED" || row.stage === "HIRED") ? (
            <HirePanel
              matchId={row.matchId}
              stage={row.stage}
              jobTitle={job.title}
              defaultName={contact.name ?? ""}
              defaultEmail={contact.email ?? ""}
              headcount={panel.headcount}
              hiredCount={panel.hiredCount}
              hiredUser={panel.hiredUser}
              placement={panel.placement}
            />
          ) : null}

          <div className="candidate-layout">
            <div className="candidate-main">
              <section className="panel candidate-section" aria-labelledby="why-score">
                <h2 id="why-score">Why this score</h2>
                <ul className="component-list">
                  {breakdown.components.map((c) => (
                    <li key={c.key}>
                      <div className="component-top">
                        <span>{c.label}</span>
                        <span>{Math.round(c.points)} of {c.weight} points</span>
                      </div>
                      <div className="match-bar" role="img" aria-label={`${c.label}: ${Math.round(c.ratio * 100)} percent satisfied`}>
                        <span className={`band-${row.band}`} style={{ width: `${Math.round(c.ratio * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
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
                <h2 id="skills-heading">Skill-by-skill</h2>
                <div className="table-scroll" role="region" aria-label="Skill comparison" tabIndex={0}>
                  <table className="skill-table">
                    <thead>
                      <tr>
                        <th scope="col">Skill</th>
                        <th scope="col">Needed as</th>
                        <th scope="col">Result</th>
                        <th scope="col">Evidence</th>
                        <th scope="col">Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdown.skills.map((s) => (
                        <tr key={`${s.kind}-${s.skill}`}>
                          <th scope="row">{s.skill}</th>
                          <td>{s.kind === "required" ? "Required" : "Nice to have"}</td>
                          <td><span className={`result result-${s.status}`}>{resultText(s)}</span></td>
                          <td>{s.evidence ? EVIDENCE_LABEL[s.evidence] : "—"}</td>
                          <td className="tabular">{Math.round(s.credit * 100)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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

              <section className="panel candidate-section" aria-labelledby="history-heading">
                <h2 id="history-heading">Pipeline history</h2>
                {history.length > 0 ? (
                  <ol className="timeline">
                    {history.map((h) => (
                      <li key={h.id}>
                        <strong>{STAGE_LABEL[h.from]} → {STAGE_LABEL[h.to]}</strong>
                        <span>{h.byName} · {h.at.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
                        {h.note ? <p>{h.note}</p> : null}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="dialog-sub">No stage changes yet.</p>
                )}
              </section>
            </div>

            <aside className="candidate-side" aria-label="Candidate information">
              <section className="panel candidate-section" aria-labelledby="contact-heading">
                <h2 id="contact-heading">Candidate details</h2>
                <dl className="detail-list">
                  {contact.email ? <div><dt>Email</dt><dd><a href={`mailto:${contact.email}`}>{contact.email}</a></dd></div> : null}
                  {contact.phone ? <div><dt>Phone</dt><dd><a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{contact.phone}</a></dd></div> : null}
                  {contact.location ? <div><dt>Location</dt><dd>{contact.location}</dd></div> : null}
                  {contact.links.length > 0 ? (
                    <div>
                      <dt>Links</dt>
                      <dd>
                        <ul className="plain-list">
                          {contact.links.map((url) => (
                            <li key={url}>
                              <a href={url} target="_blank" rel="noopener noreferrer">
                                {linkLabel(url)}
                                <span className="sr-only"> (opens in a new tab)</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  ) : null}
                  {profile.education.length > 0 ? <div><dt>Education</dt><dd>{profile.education.join("; ")}</dd></div> : null}
                  {profile.languages.length > 0 ? <div><dt>Languages</dt><dd>{profile.languages.join(", ")}</dd></div> : null}
                  {profile.certifications.length > 0 ? <div><dt>Certifications</dt><dd>{profile.certifications.join("; ")}</dd></div> : null}
                </dl>
                {!hasContact ? <p className="dialog-sub">No contact details were found in this CV.</p> : null}
              </section>

              {profile.summary ? (
                <section className="panel candidate-section" aria-labelledby="summary-heading">
                  <h2 id="summary-heading">AI summary</h2>
                  <p>{profile.summary}</p>
                </section>
              ) : null}

              {otherJobs.length > 0 ? (
                <section className="panel candidate-section no-print" aria-labelledby="other-jobs-heading">
                  <h2 id="other-jobs-heading">Other jobs</h2>
                  <ul className="other-jobs">
                    {otherJobs.map((j) => (
                      <li key={j.jobId}>
                        <Link href={`/recruitment/${j.jobId}/candidates/${row.candidateId}`}>{j.title}</Link>
                        <span className={`status-pill band-pill-${j.band}`}>{j.score}% · {BAND_LABEL[j.band]}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
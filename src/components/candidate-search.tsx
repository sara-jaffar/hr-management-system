"use client";

import { useRef, useState, useTransition } from "react";
import {
  backfillEmbeddings,
  reindexAllEmbeddings,
  searchCandidates,
  type SearchHit,
  type SearchPage,
} from "@/app/actions/candidate-search";
import { SkillInput } from "@/components/skill-input";

const EXAMPLES = [
  "frontend developer with React projects",
  "backend engineer who knows PostgreSQL",
  "recent graduate with a Next.js project",
];

const STAGE_LABEL: Record<string, string> = {
  SUGGESTED: "Suggested",
  SHORTLISTED: "Shortlisted",
  INTERVIEWING: "Interviewing",
  OFFERED: "Offered",
  HIRED: "Hired",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export function CandidateSearch({ canManage }: { canManage: boolean }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchPage | null>(null);
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [minYears, setMinYears] = useState("0");
  const [stage, setStage] = useState("");
  const [includeClosed, setIncludeClosed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const reindexOffset = useRef(0);

  function run(text: string, page = 1) {
    setMessage(null);
    startTransition(async () => {
      const result = await searchCandidates({
        query: text,
        minYears,
        requiredSkills,
        stage: stage || null,
        includeClosed,
        page,
      });
      if (result.ok) {
        setResults((previous) =>
          page > 1 && previous
            ? { ...result.data, hits: [...previous.hits, ...result.data.hits] }
            : result.data,
        );
      }
      else setMessage(result.message);
    });
  }

  function backfill() {
    setMessage(null);
    startTransition(async () => {
      const result = await backfillEmbeddings();
      setMessage(
        result.ok
          ? `Indexed ${result.data.indexed} of ${result.data.total} candidates. ${result.data.remaining} left.`
          : result.message,
      );
    });
  }

  function reindexAll() {
    setMessage("Re-indexing...");
    startTransition(async () => {
      while (true) {
        const result = await reindexAllEmbeddings(reindexOffset.current);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        const { processed, next, total, stopped } = result.data;
        if (next === null) {
          reindexOffset.current = 0;
          setMessage(`Re-indexed all ${total} candidates.`);
          return;
        }
        reindexOffset.current = next;
        if (stopped) {
          setMessage(`Paused at ${processed} of ${total} (probably a rate limit). Wait a minute and press the button again to continue.`);
          return;
        }
        setMessage(`Re-indexed ${processed} of ${total}...`);
      }
    });
  }

  return (
    <>
      <section className="panel search-panel" aria-label="Smart candidate search">
        <form
          className="search-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(query);
          }}
        >
          <label className="sr-only" htmlFor="candidate-search-query">Describe the candidate you are looking for</label>
          <input id="candidate-search-query" className="ds-input" value={query} maxLength={300} onChange={(e) => setQuery(e.target.value)} placeholder="Describe the person you are looking for" />
          <button className="primary-button" type="submit" disabled={pending || query.trim().length < 3}>
            {pending ? "Searching..." : "Search"}
          </button>
        </form>

        <div className="search-filters">
          <label className="ds-field">
            <span>Minimum experience</span>
            <input className="ds-input" type="number" min="0" max="60" step="1" value={minYears} onChange={(event) => setMinYears(event.target.value)} />
          </label>
          <label className="ds-field">
            <span>Job stage</span>
            <select className="ds-select" value={stage} onChange={(event) => setStage(event.target.value)}>
              <option value="">Active candidates</option>
              <option value="SUGGESTED">Suggested</option>
              <option value="SHORTLISTED">Shortlisted</option>
              <option value="INTERVIEWING">Interviewing</option>
              <option value="OFFERED">Offered</option>
              <option value="HIRED">Hired</option>
              <option value="REJECTED">Rejected</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
          </label>
          <SkillInput name="requiredSkills" label="Required skills" placeholder="React, PostgreSQL..." onChange={setRequiredSkills} hint="Candidates must have every selected skill." />
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <input
            type="checkbox"
            checked={includeClosed}
            disabled={stage !== ""}
            onChange={(event) => setIncludeClosed(event.target.checked)}
          />
          <span>Include hired, rejected and withdrawn candidates</span>
        </label>

        <div className="search-suggestions">
          <span>Try:</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              className="filter-chip"
              type="button"
              disabled={pending}
              onClick={() => {
                setQuery(example);
                run(example);
              }}
            >
              {example}
            </button>
          ))}
          {canManage ? (
            <span style={{ marginLeft: "auto", display: "flex", gap: "0.5rem" }}>
              <button className="secondary-button btn-sm" type="button" disabled={pending} onClick={backfill}>
                Index older CVs
              </button>
              <button className="secondary-button btn-sm" type="button" disabled={pending} onClick={reindexAll}>
                Re-index all CVs
              </button>
            </span>
          ) : null}
        </div>

        {message ? <p className="search-status" role="status">{message}</p> : null}
      </section>

      {results ? (
        <section className="panel" aria-label="Search results">
          <p className="sr-only" aria-live="polite">
            Showing {results.hits.length} of {results.total} search result{results.total === 1 ? "" : "s"}.
          </p>
          {results.hits.length === 0 ? (
            <p className="empty-state">
              No matching candidates. Try different filters, upload CVs, or press &quot;Index older CVs&quot;.
            </p>
          ) : (
            <ul className="search-results">
              {results.hits.map((hit: SearchHit) => {
                const primary = hit.jobs[0];
                return (
                  <li className="search-hit" key={hit.id}>
                    <div>
                      <h3>
                        {primary ? <a href={`/recruitment/${primary.jobId}/candidates/${hit.candidateId}`}>{hit.name}</a> : hit.name}
                      </h3>
                      {hit.headline ? <p>{hit.headline}</p> : null}
                      <p>{hit.summary}</p>
                      <p className="search-match-reason">{hit.reason}</p>
                      <div className="search-hit-meta">
                        <span>{hit.years} year{hit.years === 1 ? "" : "s"} experience</span>
                        {hit.topSkills.map((skill) => <span className="chip chip-soft" key={skill}>{skill}</span>)}
                        {hit.staleEmbedding ? <span className="chip chip-soft">Stale analysis</span> : null}
                      </div>
                      <div className="search-hit-meta">
                        {hit.jobs.length === 0 ? (
                          <span className="chip chip-soft">Not matched to a job yet</span>
                        ) : (
                          hit.jobs.map((job) => (
                            <a
                              key={job.matchId}
                              className="chip chip-soft"
                              href={`/recruitment/${job.jobId}/candidates/${hit.candidateId}`}
                            >
                              {job.jobTitle} · {STAGE_LABEL[job.stage] ?? job.stage}
                            </a>
                          ))
                        )}
                      </div>
                      <div className="search-hit-actions">
                        {primary ? (
                          <a className="table-action-link" href={`/recruitment/${primary.jobId}/candidates/${hit.candidateId}`}>View candidate</a>
                        ) : null}
                        <a className="table-action-link" href={`/recruitment/cv/${hit.candidateId}`} target="_blank" rel="noopener noreferrer">View CV</a>
                      </div>
                    </div>
                    <div className="similarity">
                      <strong>{hit.similarity}%</strong>
                      <small>Relevance</small>
                      <div className="similarity-bar" aria-hidden>
                        <span style={{ width: `${Math.max(0, Math.min(100, hit.similarity))}%` }} />
                      </div>
                      <small>
                        Semantic {hit.semantic}%
                        {hit.skillsTotal > 0 ? ` · Skills ${hit.matchedSkills.length}/${hit.skillsTotal}` : ""}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {results.hasMore ? <button className="secondary-button" type="button" disabled={pending} onClick={() => run(query, results.page + 1)}>Show more</button> : null}
        </section>
      ) : null}
    </>
  );
}
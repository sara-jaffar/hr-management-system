"use client";

import { useState, useTransition } from "react";
import { backfillEmbeddings, searchCandidates, type SearchHit } from "@/app/actions/candidate-search";

const EXAMPLES = [
  "frontend developer with React projects",
  "backend engineer who knows PostgreSQL",
  "recent graduate with a Next.js project",
];

export function CandidateSearch({ canManage }: { canManage: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(text: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await searchCandidates(text);
      if (result.ok) setHits(result.data);
      else setMessage(result.message);
    });
  }

  function backfill() {
    setMessage(null);
    startTransition(async () => {
      const result = await backfillEmbeddings();
      setMessage(
        result.ok
          ? `Indexed ${result.data.done} candidate${result.data.done === 1 ? "" : "s"}. ${result.data.remaining} left.`
          : result.message,
      );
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
          <input
            className="ds-input"
            value={query}
            maxLength={300}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe the person you are looking for"
            aria-label="Describe the candidate you are looking for"
          />
          <button className="primary-button" type="submit" disabled={pending || query.trim().length < 3}>
            {pending ? "Searching..." : "Search"}
          </button>
        </form>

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
            <button className="secondary-button btn-sm" type="button" disabled={pending} onClick={backfill} style={{ marginLeft: "auto" }}>
              Index older CVs
            </button>
          ) : null}
        </div>

        {message ? <p className="search-status" role="status">{message}</p> : null}
      </section>

      {hits ? (
        <section className="panel" aria-label="Search results">
          {hits.length === 0 ? (
            <p className="empty-state">
              No indexed candidates yet. Upload CVs, or press &quot;Index older CVs&quot;.
            </p>
          ) : (
            <ul className="search-results">
              {hits.map((hit) => (
                <li className="search-hit" key={hit.id}>
                  <div>
                    <h3 title={hit.fileName}>{hit.fileName}</h3>
                    <p>{hit.summary}</p>
                  </div>
                  <div className="similarity">
                    <strong>{hit.similarity}%</strong>
                    <small>Relevance</small>
                    <div className="similarity-bar" aria-hidden>
                      <span style={{ width: `${Math.max(0, Math.min(100, hit.similarity))}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}
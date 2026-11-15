"use client";

import { useState, useTransition } from "react";
import { backfillEmbeddings, searchCandidates, type SearchHit } from "@/app/actions/candidate-search";

export function CandidateSearch({ canManage }: { canManage: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function search(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await searchCandidates(query);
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
    <section className="panel" aria-label="Smart candidate search">
      <form onSubmit={search} style={{ display: "flex", gap: 8 }}>
        <input
          className="ds-input"
          style={{ flex: 1 }}
          value={query}
          maxLength={300}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. frontend developer who built a dashboard with React"
          aria-label="Describe the candidate you are looking for"
        />
        <button className="primary-button" type="submit" disabled={pending || query.trim().length < 3}>
          {pending ? "Searching..." : "Search"}
        </button>
      </form>

      {canManage ? (
        <p style={{ marginTop: 12 }}>
          <button className="secondary-button" type="button" disabled={pending} onClick={backfill}>
            Index older CVs
          </button>
        </p>
      ) : null}

      {message ? <p role="status">{message}</p> : null}

      {hits ? (
        hits.length === 0 ? (
          <p className="page-subtitle">No indexed candidates yet. Upload CVs, or press &quot;Index older CVs&quot;.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12, marginTop: 16 }}>
            {hits.map((hit) => (
              <li key={hit.id}>
                <strong>{hit.fileName}</strong> · {hit.similarity}% match
                <p style={{ margin: "4px 0 0" }}>{hit.summary}</p>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CandidateActions } from "@/components/candidate-actions";
import { BAND_LABEL, type Band } from "@/lib/score";
import type { CandidateRow } from "@/lib/recruitment-queries";

type SortKey = "score" | "years" | "name";
type Filter = "all" | Band;

const BAND_CLASS: Record<Band, string> = { strong: "status-approved", possible: "status-pending", weak: "status-rejected" };
const FILTERS: Filter[] = ["all", "strong", "possible", "weak"];

export function CandidateTable({ rows, canManage, jobId }: { rows: CandidateRow[]; canManage: boolean; jobId: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "score", dir: "desc" });

  const counts = useMemo(
    () => ({
      all: rows.length,
      strong: rows.filter((r) => r.band === "strong").length,
      possible: rows.filter((r) => r.band === "possible").length,
      weak: rows.filter((r) => r.band === "weak").length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const factor = sort.dir === "asc" ? 1 : -1;
    return rows
      .filter((r) => {
        if (filter !== "all" && r.band !== filter) return false;
        if (!q) return true;
        const haystack = [r.displayName, r.fileName, r.profile.contact.email ?? "", ...r.profile.skills.map((s) => s.name)]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        let diff = 0;
        if (sort.key === "score") diff = a.score - b.score;
        else if (sort.key === "years") diff = a.breakdown.experienceYears - b.breakdown.experienceYears;
        else diff = a.displayName.localeCompare(b.displayName);
        return diff * factor || a.displayName.localeCompare(b.displayName);
      });
  }, [rows, filter, query, sort]);

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" },
    );
  }

  function sortHeader(label: string, key: SortKey) {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className="sort-button" onClick={() => toggleSort(key)}>
          {label}
          <span aria-hidden="true">{active ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}</span>
        </button>
      </th>
    );
  }

  return (
    <section className="panel workflow-table-panel candidate-table-panel" aria-labelledby="candidates-heading">
      <div className="candidate-toolbar">
        <div>
          <p className="eyebrow">CANDIDATES</p>
          <h2 id="candidates-heading">Ranked by match</h2>
          <p className="toolbar-note">AI-assisted ranking to support, not replace, a hiring decision.</p>
        </div>
        <div className="toolbar-controls">
          <div className="filter-chips" role="group" aria-label="Filter by match level">
            {FILTERS.map((f) => (
              <button key={f} type="button" className="filter-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : BAND_LABEL[f]} <span className="filter-count">{counts[f]}</span>
              </button>
            ))}
          </div>
          <div className="candidate-search">
            <label htmlFor="candidate-search" className="sr-only">Search candidates by name, email or skill</label>
            <input
              id="candidate-search"
              type="search"
              placeholder="Search name, email or skill"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        Showing {visible.length} of {rows.length} candidates
      </p>

      <div className="table-scroll" role="region" aria-label="Candidates table" tabIndex={0}>
        <table className="directory-table candidate-table">
          <caption className="sr-only">Candidates for this job, with match score, required skill coverage and experience</caption>
          <thead>
            <tr>
              {sortHeader("Candidate", "name")}
              {sortHeader("Match", "score")}
              <th scope="col">Required skills</th>
              <th scope="col">Missing</th>
              {sortHeader("Experience", "years")}
              <th scope="col">CV</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const required = r.breakdown.skills.filter((s) => s.kind === "required");
              const covered = required.filter((s) => s.credit > 0).length;
              return (
                <tr key={r.candidateId}>
                  <th scope="row" className="candidate-cell">
                    <Link className="name-button" href={`/recruitment/${jobId}/candidates/${r.candidateId}`}>
                      {r.displayName}
                      <span className="sr-only">: view score details</span>
                    </Link>
                    <span className="sub-line">{r.profile.contact.email ?? r.fileName}</span>
                    {r.needsReanalysis ? <span className="chip chip-soft">Older analysis</span> : null}
                  </th>
                  <td>
                    <div className="match-cell">
                      <span className="match-score">{r.score}%</span>
                      <div className="match-bar" role="img" aria-label={`Match ${r.score} percent, ${BAND_LABEL[r.band]}`}>
                        <span className={`band-${r.band}`} style={{ width: `${r.score}%` }} />
                      </div>
                      <span className={`status-pill ${BAND_CLASS[r.band]}`}>{BAND_LABEL[r.band]}</span>
                    </div>
                  </td>
                  <td className="tabular">
                    {covered} of {required.length}
                  </td>
                  <td>
                    {r.missing.length === 0 ? (
                      <span className="cv-muted">None</span>
                    ) : (
                      <div className="chip-row">
                        {r.missing.slice(0, 3).map((s) => (
                          <span className="chip chip-missing" key={s}>{s}</span>
                        ))}
                        {r.missing.length > 3 ? <span className="chip chip-soft">+{r.missing.length - 3}</span> : null}
                      </div>
                    )}
                  </td>
                  <td className="tabular">
                    {r.breakdown.experienceYears} yrs{r.breakdown.experienceEstimated ? " (est.)" : ""}
                  </td>
                  <td>
                    <CandidateActions candidateId={r.candidateId} name={r.displayName} hasFile={r.hasFile} canManage={canManage} compact />
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 ? (
              <tr>
                <td className="leave-empty" colSpan={6}>
                  <strong>{rows.length === 0 ? "No candidates yet" : "No candidates match these filters"}</strong>
                  <span>
                    {rows.length === 0 ? "Upload CVs above to see ranked matches." : "Try a different search or filter."}
                  </span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
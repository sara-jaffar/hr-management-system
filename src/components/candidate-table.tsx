"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CandidateActions } from "@/components/candidate-actions";
import { CandidateStageActions } from "@/components/candidate-stage-actions";
import type { ApplicationStage } from "@/generated/prisma/enums";
import { STAGE_CLASS, STAGE_LABEL, STAGE_ORDER } from "@/lib/recruitment-labels";
import { BAND_LABEL, type Band } from "@/lib/score";
import type { CandidateRow } from "@/lib/recruitment-queries";

type SortKey = "score" | "years" | "name";
type Filter = "all" | Band;
type StageFilter = "all" | ApplicationStage;

const BAND_CLASS: Record<Band, string> = { strong: "status-approved", possible: "status-pending", weak: "status-rejected" };
const FILTERS: Filter[] = ["all", "strong", "possible", "weak"];

type Props = { rows: CandidateRow[]; canManage: boolean; jobId: string; jobOpen: boolean };

export function CandidateTable({ rows, canManage, jobId, jobOpen }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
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

  const stageCounts = useMemo(() => {
    const map = new Map<ApplicationStage, number>();
    for (const r of rows) map.set(r.stage, (map.get(r.stage) ?? 0) + 1);
    return map;
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const factor = sort.dir === "asc" ? 1 : -1;
    return rows
      .filter((r) => {
        if (filter !== "all" && r.band !== filter) return false;
        if (stageFilter !== "all" && r.stage !== stageFilter) return false;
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
  }, [rows, filter, stageFilter, query, sort]);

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

  const columnCount = 6;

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
            <label htmlFor="stage-filter" className="sr-only">Filter by stage</label>
            <select id="stage-filter" value={stageFilter} onChange={(e) => setStageFilter(e.target.value as StageFilter)}>
              <option value="all">All stages</option>
              {STAGE_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABEL[s]} ({stageCounts.get(s) ?? 0})
                </option>
              ))}
            </select>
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
          <caption className="sr-only">Candidates for this job, with match score, stage, required skill coverage and experience</caption>
          <thead>
            <tr>
              {sortHeader("Candidate", "name")}
              {sortHeader("Match", "score")}
              <th scope="col">Stage</th>
              <th scope="col">Skills</th>
              {sortHeader("Experience", "years")}
              <th scope="col" className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const required = r.breakdown.skills.filter((s) => s.kind === "required");
              const covered = required.filter((s) => s.credit > 0).length;
              return (
                <tr key={r.candidateId}>
                  <th scope="row">
                    <div className="candidate-cell">
                      <Link className="name-button" href={`/recruitment/${jobId}/candidates/${r.candidateId}`}>
                        {r.displayName}
                        <span className="sr-only">: view score details</span>
                      </Link>
                      <span className="sub-line">{r.profile.contact.email ?? r.fileName}</span>
                      {r.needsReanalysis ? <span className="chip chip-soft">Older analysis</span> : null}
                    </div>
                  </th>
                  <td>
                    <div className="match-cell">
                      <span className="match-head">
                        <span className="match-score">{r.score}%</span>
                        <span className={`status-pill ${BAND_CLASS[r.band]}`}>{BAND_LABEL[r.band]}</span>
                      </span>
                      <div className="match-bar" role="img" aria-label={`Match ${r.score} percent, ${BAND_LABEL[r.band]}`}>
                        <span className={`band-${r.band}`} style={{ width: `${r.score}%` }} />
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`status-pill ${STAGE_CLASS[r.stage]}`}>{STAGE_LABEL[r.stage]}</span>
                    {r.stage === "HIRED" && r.accountDeactivated ? (
                      <span className="chip chip-soft">Deactivated</span>
                    ) : null}
                  </td>
                  <td>
                    <div className="skills-cell">
                      <span className="tabular">{covered} of {required.length} required</span>
                      {r.missing.length > 0 ? (
                        <span className="skills-missing">
                          Missing: {r.missing.slice(0, 2).join(", ")}
                          {r.missing.length > 2 ? ` +${r.missing.length - 2}` : ""}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="tabular">
                    {r.breakdown.experienceYears} yrs{r.breakdown.experienceEstimated ? " (est.)" : ""}
                  </td>
                  <td className="col-actions">
                    <div className="row-action-group">
                      <CandidateActions
                        candidateId={r.candidateId}
                        name={r.displayName}
                        hasFile={r.hasFile}
                        canManage={canManage}
                        compact
                      />
                      {canManage ? (
                        <CandidateStageActions
                          matchId={r.matchId}
                          stage={r.stage}
                          name={r.displayName}
                          jobOpen={jobOpen}
                          variant="icon"
                        />
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 ? (
              <tr>
                <td className="leave-empty" colSpan={columnCount}>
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
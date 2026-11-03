"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPosition, deletePosition, updatePosition } from "@/app/actions/assignments";
import type { ActionResult } from "@/lib/action-result";

type Props = {
  departmentId: string;
  positions: { id: string; title: string; count: number }[];
};

export function PositionManager({ departmentId, positions }: Props) {
  const router = useRouter();
  const [newTitle, setNewTitle] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(task: () => Promise<ActionResult<unknown>>): Promise<boolean> {
    setPending(true);
    setError(null);
    try {
      const result = await task();
      if (!result.ok) {
        setError(result.message);
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Something went wrong. Please try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function add() {
    if (await run(() => createPosition({ departmentId, title: newTitle }))) {
      setNewTitle("");
      setIsAdding(false);
    }
  }

  async function rename(id: string) {
    if (await run(() => updatePosition({ id, title: draft }))) setEditingId(null);
  }

  return (
    <section className="panel employee-list-panel" aria-label="Positions">
      <div className="workflow-table-toolbar">
        <div>
          <h2>Positions</h2>
          <p>Job titles available in this department.</p>
        </div>
        <button className="secondary-button" onClick={() => { setError(null); setIsAdding(true); }} type="button">
          + Add position
        </button>
      </div>

      <ul className="position-list">
        {positions.map((position) => (
          <li className="position-row" key={position.id}>
            {editingId === position.id ? (
              <input
                aria-label="Position title"
                autoFocus
                className="ds-input"
                disabled={pending}
                maxLength={100}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void rename(position.id); if (e.key === "Escape") setEditingId(null); }}
                value={draft}
              />
            ) : (
              <strong>{position.title}</strong>
            )}
            <span className="field-hint">{position.count} {position.count === 1 ? "person" : "people"}</span>
            <div className="team-actions">
              {editingId === position.id ? (
                <>
                  <button className="table-action-link" disabled={pending} onClick={() => void rename(position.id)} type="button">Save</button>
                  <button className="table-action-link" disabled={pending} onClick={() => setEditingId(null)} type="button">Cancel</button>
                </>
              ) : (
                <>
                  <button className="table-action-link" disabled={pending} onClick={() => { setEditingId(position.id); setDraft(position.title); }} type="button">Rename</button>
                  <button
                    className="table-action-danger"
                    disabled={pending || position.count > 0}
                    onClick={() => void run(() => deletePosition({ id: position.id }))}
                    title={position.count > 0 ? "Move the people in this position first" : "Delete position"}
                    type="button"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
        {positions.length === 0 ? <li className="field-hint">No positions yet. Add the first one below.</li> : null}
      </ul>

      {error && !isAdding ? <p className="dpt-error" role="alert">{error}</p> : null}
      {isAdding ? (
        <div className="dpt-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setIsAdding(false); }}>
          <section aria-labelledby="add-position-title" aria-modal="true" className="dpt-modal position-modal" role="dialog">
            <div className="dpt-modal-head">
              <div>
                <p className="eyebrow">NEW POSITION</p>
                <h2 id="add-position-title">Add a position</h2>
                <p>Create a job title that employees in this department can be assigned to.</p>
              </div>
              <button aria-label="Close add position dialog" className="dpt-close" onClick={() => setIsAdding(false)} type="button">×</button>
            </div>
            <label className="ds-field position-modal-field">
              <span>Position title</span>
              <input
                autoFocus
                className="ds-input"
                disabled={pending}
                maxLength={100}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }}
                placeholder="e.g. Frontend Developer"
                value={newTitle}
              />
            </label>
            {error ? <p className="dpt-error" role="alert">{error}</p> : null}
            <div className="dpt-form-actions">
              <button className="ds-btn ds-btn-ghost" disabled={pending} onClick={() => setIsAdding(false)} type="button">Cancel</button>
              <button className="ds-btn ds-btn-primary" disabled={pending || newTitle.trim().length < 2} onClick={() => void add()} type="button">
                {pending ? "Adding..." : "Add position"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

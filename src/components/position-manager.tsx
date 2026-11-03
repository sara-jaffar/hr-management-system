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
    if (await run(() => createPosition({ departmentId, title: newTitle }))) setNewTitle("");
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

      <div className="position-add">
        <input
          aria-label="New position title"
          className="ds-input"
          disabled={pending}
          maxLength={100}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }}
          placeholder="e.g. Frontend Developer"
          value={newTitle}
        />
        <button className="secondary-button" disabled={pending || newTitle.trim().length < 2} onClick={() => void add()} type="button">
          Add position
        </button>
      </div>
      {error ? <p className="dpt-error" role="alert">{error}</p> : null}
    </section>
  );
}

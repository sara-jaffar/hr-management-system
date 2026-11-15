"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { assignUserToDepartment } from "@/app/actions/assignments";
import type { DepartmentChoice } from "@/lib/assignment-suggestions";

export type UnassignedPerson = {
  userId: string;
  name: string;
  email: string;
  role: "EMPLOYEE" | "MANAGER" | "HR_ADMIN";
  jobTitle: string | null;
  skills: string[];
  hasProfile: boolean;
  suggestion: { departmentId: string; positionId: string | null; reason: string } | null;
};

const NEW_POSITION = "__new__";

function suggestionLabel(person: UnassignedPerson, departments: DepartmentChoice[]): string | null {
  if (!person.suggestion) return null;
  const department = departments.find((d) => d.id === person.suggestion?.departmentId);
  if (!department) return null;
  const position = department.positions.find((p) => p.id === person.suggestion?.positionId);
  return position ? `${department.name} › ${position.title}` : department.name;
}

function AssignDialog({
  person,
  departments,
  onClose,
}: {
  person: UnassignedPerson;
  departments: DepartmentChoice[];
  onClose: () => void;
}) {
  const router = useRouter();
  const suggestion = person.suggestion;
  const [departmentId, setDepartmentId] = useState(suggestion?.departmentId ?? "");
  const [choice, setChoice] = useState(suggestion ? (suggestion.positionId ?? NEW_POSITION) : "");
  const [newTitle, setNewTitle] = useState(person.jobTitle ?? "");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [makeManager, setMakeManager] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const department = departments.find((d) => d.id === departmentId);
  const canLeadDepartment = person.role === "MANAGER" && department !== undefined && !department.hasManager;
  const titleOk = newTitle.trim().length >= 2;
  const canSubmit = Boolean(departmentId) && Boolean(choice) && (choice !== NEW_POSITION || titleOk);
  const label = suggestionLabel(person, departments);

  function changeDepartment(id: string) {
    setDepartmentId(id);
    setMakeManager(false);
    const next = departments.find((d) => d.id === id);
    setChoice(next && next.positions.length === 0 ? NEW_POSITION : "");
  }

  async function submit() {
    if (!canSubmit || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await assignUserToDepartment({
        userId: person.userId,
        departmentId,
        positionId: choice === NEW_POSITION ? null : choice,
        newPositionTitle: choice === NEW_POSITION ? newTitle.trim() : null,
        startDate,
        makeManager: canLeadDepartment && makeManager,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onClose();
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="dpt-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <section aria-labelledby="assign-title" aria-modal="true" className="dpt-modal" role="dialog">
        <div className="dpt-modal-head">
          <div>
            <h2 id="assign-title">Assign {person.name}</h2>
            <p>
              {person.jobTitle ? `Profile job title: ${person.jobTitle}.` : "This person has not filled in a job title yet."}
              {label ? ` Suggested: ${label}. ${person.suggestion?.reason ?? ""}` : ""}
            </p>
          </div>
          <button aria-label="Close" className="dpt-close" disabled={pending} onClick={onClose} type="button">×</button>
        </div>

        <div className="dpt-form">
          <label className="ds-field">
            <span>Department</span>
            <select className="ds-select" disabled={pending} onChange={(e) => changeDepartment(e.target.value)} value={departmentId}>
              <option value="">Select a department</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>

          {department ? (
            <label className="ds-field">
              <span>Position</span>
              <select className="ds-select" disabled={pending} onChange={(e) => setChoice(e.target.value)} value={choice}>
                <option value="">Select a position</option>
                {department.positions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                <option value={NEW_POSITION}>+ Create a new position</option>
              </select>
            </label>
          ) : null}

          {choice === NEW_POSITION ? (
            <label className="ds-field">
              <span>New position title</span>
              <input className="ds-input" disabled={pending} maxLength={100} onChange={(e) => setNewTitle(e.target.value)} value={newTitle} />
            </label>
          ) : null}

          <label className="ds-field">
            <span>Start date</span>
            <input className="ds-input" disabled={pending} onChange={(e) => setStartDate(e.target.value)} type="date" value={startDate} />
          </label>

          {canLeadDepartment ? (
            <label className="profile-check">
              <input checked={makeManager} disabled={pending} onChange={(e) => setMakeManager(e.target.checked)} type="checkbox" />
              <span>Make {person.name} the manager of {department?.name}. It has no manager yet.</span>
            </label>
          ) : null}

          {error ? <p className="dpt-error" role="alert">{error}</p> : null}
          <div className="dpt-form-actions">
            <button className="ds-btn ds-btn-ghost" disabled={pending} onClick={onClose} type="button">Cancel</button>
            <button className="ds-btn ds-btn-primary" disabled={!canSubmit || pending} onClick={() => void submit()} type="button">
              {pending ? "Assigning..." : "Assign"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function UnassignedQueue({ people, departments }: { people: UnassignedPerson[]; departments: DepartmentChoice[] }) {
  const [active, setActive] = useState<UnassignedPerson | null>(null);

  return (
    <section className="panel workflow-table-panel" aria-label="Awaiting assignment">
      <div className="workflow-table-toolbar">
        <div>
          <h2>Awaiting assignment</h2>
          <p>
            {people.length === 0
              ? "Everyone with an active or invited account has a department."
              : `${people.length} ${people.length === 1 ? "person needs" : "people need"} a department and position.`}
          </p>
        </div>
      </div>

      {people.length > 0 ? (
        <div className="unassigned-list">
          {people.map((person) => {
            const label = suggestionLabel(person, departments);
            return (
              <article className="unassigned-card" key={person.userId}>
                <span className="employee-detail-avatar">{person.name.slice(0, 1).toUpperCase()}</span>
                <div className="unassigned-main">
                  <strong>{person.name}</strong>
                  <span className="sub-line">
                    {person.jobTitle ?? (person.hasProfile ? "No job title" : "Profile not filled in yet")} · {person.email}
                  </span>
                  {person.skills.length > 0 ? (
                    <ul className="chip-row" aria-label={`Skills of ${person.name}`}>
                      {person.skills.slice(0, 5).map((skill) => <li className="chip" key={skill}>{skill}</li>)}
                      {person.skills.length > 5 ? <li className="chip chip-soft">+{person.skills.length - 5}</li> : null}
                    </ul>
                  ) : null}
                  {label ? <span className="suggest-note">Suggested: {label}</span> : null}
                </div>
                <span className={`employee-role-badge${person.role === "MANAGER" ? " manager" : ""}`}>
                  {person.role === "MANAGER" ? "Manager" : person.role === "HR_ADMIN" ? "HR administrator" : "Employee"}
                </span>
                <div className="unassigned-actions">
                  <Link className="table-action-link" href={`/admin/profiles/${person.userId}`}>Profile</Link>
                  <button className="primary-button" onClick={() => setActive(person)} type="button">Assign</button>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {active ? <AssignDialog key={active.userId} person={active} departments={departments} onClose={() => setActive(null)} /> : null}
    </section>
  );
}
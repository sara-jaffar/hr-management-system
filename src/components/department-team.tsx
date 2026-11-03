"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changeEmployeePosition, removeEmployeeFromDepartment } from "@/app/actions/assignments";
import type { ActionResult } from "@/lib/action-result";

export type TeamMember = {
  id: string;
  userId: string;
  name: string;
  email: string;
  positionId: string;
  isManager: boolean;
};

type Props = {
  members: TeamMember[];
  positions: { id: string; title: string }[];
};

export function DepartmentTeam({ members, positions }: Props) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(id: string, task: () => Promise<ActionResult<unknown>>) {
    setBusyId(id);
    setError(null);
    try {
      const result = await task();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setConfirmId(null);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  if (members.length === 0) {
    return (
      <div className="empty-team-card">
        <strong>No employees assigned yet</strong>
        <span>New people waiting for a department are listed on the People page.</span>
        <Link className="text-link" href="/admin/people">Open People</Link>
      </div>
    );
  }

  return (
    <>
      {error ? <p className="dpt-error" role="alert">{error}</p> : null}
      <div className="employee-card-list">
        {members.map((member) => {
          const busy = busyId === member.id;
          return (
            <article className="team-card" key={member.id}>
              <span className="employee-detail-avatar">{member.name.slice(0, 1).toUpperCase()}</span>
              <div className="employee-detail-copy">
                <strong>{member.name}</strong>
                <small>{member.email}</small>
              </div>
              <span className={`employee-role-badge${member.isManager ? " manager" : ""}`}>
                {member.isManager ? "Department manager" : "Employee"}
              </span>
              <label className="team-position">
                <span className="sr-only">Position of {member.name}</span>
                <select
                  className="ds-select"
                  disabled={busy}
                  onChange={(e) => void run(member.id, () => changeEmployeePosition({ employeeId: member.id, positionId: e.target.value }))}
                  value={member.positionId}
                >
                  {positions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </label>
              <div className="team-actions">
                <Link className="table-action-link" href={`/admin/profiles/${member.userId}`}>Profile</Link>
                <Link className="table-action-link" href={`/admin/people/${member.id}/edit`}>Edit</Link>
                {member.isManager ? (
                  <span className="admin-muted-action">Change manager to remove</span>
                ) : confirmId === member.id ? (
                  <>
                    <button className="table-action-danger" disabled={busy} onClick={() => void run(member.id, () => removeEmployeeFromDepartment({ employeeId: member.id }))} type="button">
                      {busy ? "Removing..." : "Confirm remove"}
                    </button>
                    <button className="table-action-link" disabled={busy} onClick={() => setConfirmId(null)} type="button">Cancel</button>
                  </>
                ) : (
                  <button className="table-action-danger" onClick={() => setConfirmId(member.id)} type="button">Remove</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
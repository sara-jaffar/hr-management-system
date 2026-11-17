"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { reactivateEmployee } from "@/app/actions/employees";
import type { Suggestion } from "@/lib/assignment-suggestions";

type Department = { id: string; name: string; positions: { id: string; title: string }[] };

export function ReactivateEmployeeForm({
  employeeId,
  departments,
  suggestion,
}: {
  employeeId: string;
  departments: Department[];
  suggestion?: Suggestion | null;
}) {
  const router = useRouter();
  const [departmentId, setDepartmentId] = useState(suggestion?.departmentId ?? "");
  const [positionId, setPositionId] = useState(suggestion?.positionId ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const positions = departments.find((d) => d.id === departmentId)?.positions ?? [];

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const result = await reactivateEmployee({ id: employeeId, departmentId, positionId });
      setLink(result.inviteUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reactivate this employee.");
    } finally {
      setPending(false);
    }
  }

  if (link) {
    return (
      <div className="reactivate-result" role="status">
        <p>Reactivated. Send this one-time link so they can set a new password:</p>
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invitation link" />
        <div>
          <button className="primary-button btn-sm" type="button" onClick={() => router.push("/admin/deactivated")}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {suggestion ? <p className="field-hint">Suggested placement: {departments.find((d) => d.id === suggestion.departmentId)?.name ?? "department"}{suggestion.positionId ? ` · ${departments.find((d) => d.id === suggestion.departmentId)?.positions.find((p) => p.id === suggestion.positionId)?.title ?? ""}` : ""}. {suggestion.reason}</p> : null}
      <div className="reactivate-form">
        <select
          className="ds-select"
          value={departmentId}
          onChange={(e) => {
            setDepartmentId(e.target.value);
            setPositionId("");
          }}
          aria-label="Department"
        >
          <option value="">Department</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select
          className="ds-select"
          value={positionId}
          onChange={(e) => setPositionId(e.target.value)}
          disabled={!departmentId}
          aria-label="Position"
        >
          <option value="">Position</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
        <button
          className="secondary-button btn-sm"
          type="button"
          disabled={pending || !departmentId || !positionId}
          onClick={() => void submit()}
        >
          {pending ? "Reactivating..." : "Reactivate"}
        </button>
      </div>
      {error ? <small className="admin-inline-error">{error}</small> : null}
    </div>
  );
}
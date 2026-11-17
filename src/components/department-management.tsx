"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { createDepartment } from "@/app/actions/departments";

type ManagerOption = { id: string; label: string };
type Department = {
  id: string;
  name: string;
  description: string | null;
  employeeCount: number;
  managerId?: string | null;
  manager: { user: { name: string } } | null;
};

type Props = {
  departments: Department[];
  managers: ManagerOption[];
};

type Filter = "all" | "no-manager";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function people(count: number) {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

export function DepartmentManagement({ departments, managers }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalPeople = departments.reduce((sum, d) => sum + d.employeeCount, 0);
  const withoutManager = departments.filter((d) => !d.manager).length;

  const taken = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) if (d.managerId) map.set(d.managerId, d.name);
    return map;
  }, [departments]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return departments.filter((d) => {
      if (filter === "no-manager" && d.manager) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.description?.toLowerCase().includes(q) ?? false) ||
        (d.manager?.user.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [departments, query, filter]);

  useEffect(() => {
    if (!isCreateOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setIsCreateOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [isCreateOpen, pending]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setPending(true);
    try {
      await createDepartment({
        name: String(form.get("name") ?? "").trim(),
        description: String(form.get("description") ?? "").trim() || null,
        managerId: String(form.get("managerId") ?? "") || null,
      });
      setIsCreateOpen(false);
      router.refresh();
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Unable to save department.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="dpt-page">
      <div className="dpt-toolbar">
        <div>
          <h2>All departments</h2>
          <p>
            {departments.length} {departments.length === 1 ? "department" : "departments"} · {people(totalPeople)}
            {withoutManager > 0 ? ` · ${withoutManager} without a manager` : ""}
          </p>
        </div>

        <div className="dpt-controls">
          <div className="dpt-search">
            <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="9" cy="9" r="6" />
              <path d="m14 14 3.5 3.5" />
            </svg>
            <input
              aria-label="Search departments"
              className="ds-input"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, description or manager"
              type="search"
              value={query}
            />
          </div>
          <div className="dpt-filters" role="group" aria-label="Filter departments">
            <button aria-pressed={filter === "all"} className="dpt-chip" onClick={() => setFilter("all")} type="button">
              All
            </button>
            <button aria-pressed={filter === "no-manager"} className="dpt-chip" onClick={() => setFilter("no-manager")} type="button">
              Needs manager{withoutManager > 0 ? ` (${withoutManager})` : ""}
            </button>
          </div>
          <button
            className="ds-btn ds-btn-primary"
            onClick={() => {
              setError(null);
              setIsCreateOpen(true);
            }}
            type="button"
          >
            + Add department
          </button>
        </div>
      </div>

      <div className="dpt-grid">
        {visible.map((department) => (
          <Link className="dpt-card" href={`/admin/departments/${department.id}`} key={department.id}>
            <div className="dpt-card-top">
              <h3>{department.name}</h3>
              <span className="dpt-count">
                <strong>{department.employeeCount}</strong> {department.employeeCount === 1 ? "person" : "people"}
              </span>
            </div>

            <p className="dpt-card-desc">{department.description || "No description added."}</p>

            <div className="dpt-card-foot">
              {department.manager ? (
                <div className="dpt-manager">
                  <span className="dpt-avatar" aria-hidden>{initials(department.manager.user.name)}</span>
                  <span>
                    <small>Manager</small>
                    <strong>{department.manager.user.name}</strong>
                  </span>
                </div>
              ) : (
                <div className="dpt-manager dpt-manager-empty">
                  <span className="dpt-avatar" aria-hidden>?</span>
                  <span>
                    <small>Manager</small>
                    <strong>Not assigned</strong>
                  </span>
                </div>
              )}
              <span className="dpt-card-arrow" aria-hidden>→</span>
            </div>
          </Link>
        ))}

        {visible.length === 0 ? (
          <div className="dpt-empty">
            <strong>{departments.length === 0 ? "No departments yet" : "Nothing matches"}</strong>
            {departments.length === 0
              ? "Create your first department to start organising teams."
              : "Try a different search or filter."}
          </div>
        ) : null}
      </div>

      {isCreateOpen ? (
        <div
          className="dpt-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !pending) setIsCreateOpen(false);
          }}
        >
          <section aria-labelledby="create-department-title" aria-modal="true" className="dpt-modal" role="dialog">
            <div className="dpt-modal-head">
              <div>
                <h2 id="create-department-title">New department</h2>
                <p>Create it now and pick a manager, or assign one later.</p>
              </div>
              <button aria-label="Close" className="dpt-close" onClick={() => setIsCreateOpen(false)} type="button">
                ×
              </button>
            </div>

            <form className="dpt-form" onSubmit={submit}>
              <label className="ds-field">
                <span>Name</span>
                <input autoFocus className="ds-input" name="name" required />
              </label>
              <label className="ds-field">
                <span>Description <small>optional</small></span>
                <input className="ds-input" name="description" />
              </label>
              <label className="ds-field">
                <span>Manager <small>optional</small></span>
                <select className="ds-select" defaultValue="" name="managerId">
                  <option value="">Assign later</option>
                  {managers.map((manager) => {
                    const leads = taken.get(manager.id);
                    return (
                      <option disabled={Boolean(leads)} key={manager.id} value={manager.id}>
                        {manager.label}{leads ? ` — Assigned to ${leads}` : " — Available"}
                      </option>
                    );
                  })}
                </select>
              </label>

              {error ? <p className="dpt-error" role="alert">{error}</p> : null}

              <div className="dpt-form-actions">
                <button className="ds-btn ds-btn-ghost" onClick={() => setIsCreateOpen(false)} type="button">
                  Cancel
                </button>
                <button className="ds-btn ds-btn-primary" disabled={pending} type="submit">
                  {pending ? "Creating…" : "Create department"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}
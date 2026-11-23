import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { InterviewRow, LeaveRow, OfferRow } from "@/lib/dashboard-queries";

const TZ = "Asia/Bahrain";

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ");

export const firstName = (name: string) => name.split(" ")[0] ?? name;
export const formatLongDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const formatDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const formatRange = (a: Date, b: Date) =>
  dayKey(a) === dayKey(b) ? formatDay(a) : `${formatDay(a)} – ${formatDay(b)}`;
const formatDateTime = (d: Date) =>
  d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });

/* ---------- header ---------- */

export function DashHeader({ title, subtitle, date }: { title: string; subtitle: string; date: string }) {
  return (
    <div className="dash-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <time>{date}</time>
    </div>
  );
}

/* ---------- stats strip ---------- */

export type Stat = { label: string; value: ReactNode; hint?: string; href?: string };

export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="dash-stats">
      {stats.map((s) => {
        const body = (
          <>
            <span>{s.label}</span>
            <strong>{s.value}</strong>
            {s.hint ? <small>{s.hint}</small> : null}
          </>
        );
        return s.href ? (
          <Link key={s.label} href={s.href} className="dash-stat is-link">{body}</Link>
        ) : (
          <div key={s.label} className="dash-stat">{body}</div>
        );
      })}
    </div>
  );
}

/* ---------- tasks ---------- */

export type Task = { count: number; title: string; detail?: string; href: string; urgent?: boolean };

export function TaskList({ tasks }: { tasks: Task[] }) {
  const open = tasks.filter((t) => t.count > 0);
  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <h2>To do</h2>
        {open.length > 0 ? <span className="dash-muted">{open.length} open</span> : null}
      </div>
      {open.length === 0 ? (
        <p className="dash-empty">You&apos;re all caught up. Nothing is waiting for you.</p>
      ) : (
        <ul className="dash-tasks">
          {open.map((t) => (
            <li key={t.title}>
              <Link href={t.href} className="dash-task">
                <span className={`dash-count${t.urgent ? " is-urgent" : ""}`}>{t.count}</span>
                <span className="dash-task-text">
                  <strong>{t.title}</strong>
                  {t.detail ? <small>{t.detail}</small> : null}
                </span>
                <ChevronRight aria-hidden size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- list cards ---------- */

export function ListCard({
  title,
  href,
  empty,
  children,
  isEmpty,
}: {
  title: string;
  href?: string;
  empty: string;
  isEmpty: boolean;
  children: ReactNode;
}) {
  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <h2>{title}</h2>
        {href ? <Link href={href} className="dash-link">View all</Link> : null}
      </div>
      {isEmpty ? <p className="dash-empty">{empty}</p> : <ul className="dash-list">{children}</ul>}
    </section>
  );
}

export function Row({ primary, secondary, aside }: { primary: string; secondary?: string; aside?: ReactNode }) {
  return (
    <li className="dash-row">
      <span className="dash-row-text">
        <strong>{primary}</strong>
        {secondary ? <small>{secondary}</small> : null}
      </span>
      {aside ? <span className="dash-row-aside">{aside}</span> : null}
    </li>
  );
}

export function LeaveRows({ rows, showDepartment }: { rows: LeaveRow[]; showDepartment?: boolean }) {
  return (
    <>
      {rows.map((r) => (
        <Row
          key={r.id}
          primary={r.name}
          secondary={`${titleCase(r.type)}${showDepartment && r.department ? ` · ${r.department}` : ""}`}
          aside={
            <>
              {formatRange(r.startDate, r.endDate)}
              <small>{r.days} day{r.days === 1 ? "" : "s"}</small>
            </>
          }
        />
      ))}
    </>
  );
}

export function InterviewRows({ rows }: { rows: InterviewRow[] }) {
  return (
    <>
      {rows.map((r) => (
        <Row
          key={r.id}
          primary={r.candidate}
          secondary={`${r.job} · ${r.interviewer}`}
          aside={
            <>
              {formatDateTime(r.scheduledAt)}
              <small>{titleCase(r.mode)}</small>
            </>
          }
        />
      ))}
    </>
  );
}

// Offers sent and not answered yet. The oldest wait comes first.
export function OfferRows({ rows }: { rows: OfferRow[] }) {
  return (
    <>
      {rows.map((r) => (
        <Row
          key={r.id}
          primary={r.candidate}
          secondary={r.job}
          aside={
            <>
              {r.daysWaiting === 0 ? "Today" : `${r.daysWaiting} day${r.daysWaiting === 1 ? "" : "s"}`}
              <small>waiting for reply</small>
            </>
          }
        />
      ))}
    </>
  );
}

const ROSTER_CLASS: Record<string, string> = {
  PRESENT: "status-active",
  LATE: "status-pending",
  ABSENT: "status-rejected",
  ON_LEAVE: "status-on_leave",
  NOT_RECORDED: "status-inactive",
};
export function RosterPill({ status }: { status: string }) {
  return <span className={`status-pill ${ROSTER_CLASS[status] ?? "status-inactive"}`}>{titleCase(status)}</span>;
}
export function PipelineCard({
  stages,
  href,
}: {
  stages: { label: string; count: number }[];
  href: string;
}) {
  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <h2>Hiring pipeline</h2>
        <Link href={href} className="dash-link">Open recruitment</Link>
      </div>
      <ol className="dash-pipeline">
        {stages.map((s) => (
          <li key={s.label}>
            <strong>{s.count}</strong>
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
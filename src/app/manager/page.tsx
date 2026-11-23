import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import {
  DashHeader,
  InterviewRows,
  LeaveRows,
  ListCard,
  Row,
  RosterPill,
  StatStrip,
  TaskList,
  firstName,
  formatLongDate,
  type Task,
} from "@/components/dashboard/overview-ui";
import { getManagerOverview } from "@/lib/dashboard-queries";
import { JOB_STATUS_LABEL } from "@/lib/recruitment-labels";

export const instant = false;

export default async function ManagerPage() {
  const d = await getManagerOverview();

  const shell = (children: React.ReactNode) => (
    <main className="app-shell">
      <AppSidebar activePage="overview" />
      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-divider">/</span>
            <strong>Overview</strong>
          </div>
        </header>
        <div className="page-content dash-page">{children}</div>
      </section>
    </main>
  );

  if (!d.manager) {
    return shell(
      <>
        <DashHeader
          title={`Welcome, ${firstName(d.userName)}`}
          subtitle="Your team overview."
          date={formatLongDate(d.today)}
        />
        <div className="profile-warning" role="note">
          <p>HR has not placed you in a department yet. Your team appears here as soon as that is done.</p>
          <Link className="text-link" href="/profile">Check my profile</Link>
        </div>
      </>,
    );
  }

  const a = d.attendance;

  const tasks: Task[] = [
    { count: d.leave.pending, title: "Approve team leave", detail: "Waiting for your decision", href: "/leave?tab=team&status=PENDING" },
    { count: a.notRecorded, title: "Record team attendance", detail: "Not recorded today", href: "/attendance" },
    { count: d.recruitment.inbox.candidates, title: "Review candidates or new times", detail: "Decision or proposed-time update needed", href: "/recruitment/review" },
    { count: d.recruitment.overdueInterviews, title: "Add interview feedback", detail: "Interviews held without feedback", href: "/recruitment/interviews", urgent: true },
    { count: d.people.incompleteProfiles, title: "Incomplete team profiles", href: "/employees" },
  ];

  return shell(
    <>
      <DashHeader
        title={`Welcome, ${firstName(d.userName)}`}
        subtitle={`Your team in ${d.manager.departmentName}.`}
        date={formatLongDate(d.today)}
      />

      <StatStrip
        stats={[
          { label: "Team size", value: d.teamSize, hint: "Direct reports", href: "/employees" },
          { label: "Present today", value: `${a.present + a.late}/${a.expected}`, hint: `${a.late} late`, href: "/attendance" },
          { label: "On leave today", value: a.onLeave },
          { label: "Leave approvals", value: d.leave.pending, hint: "Waiting for you", href: "/leave?tab=team&status=PENDING" },
        ]}
      />

      <TaskList tasks={tasks} />

      <div className="dash-cols">
  <div className="dash-stack">
    <ListCard
      title="Team today"
      href="/attendance"
      isEmpty={d.roster.length === 0}
      empty="Nobody reports to you yet."
    >
      {d.roster.map((m) => (
        <Row key={m.id} primary={m.name} secondary={m.position} aside={<RosterPill status={m.status} />} />
      ))}
    </ListCard>
  </div>

  <div className="dash-stack">
    <ListCard
      title="Upcoming team leave"
      href="/leave?tab=team"
      isEmpty={d.leave.upcomingList.length === 0}
      empty="No approved leave scheduled."
    >
      <LeaveRows rows={d.leave.upcomingList} />
    </ListCard>

    <ListCard
      title="My interviews"
      href="/recruitment/interviews"
      isEmpty={d.recruitment.interviews.length === 0}
      empty="No interviews scheduled."
    >
      <InterviewRows rows={d.recruitment.interviews} />
    </ListCard>

    <ListCard
      title="My job requests"
      href="/recruitment/requests"
      isEmpty={d.recruitment.requests.length === 0}
      empty="You haven't requested any hires yet."
    >
      {d.recruitment.requests.map((j) => (
        <Row
          key={j.id}
          primary={j.title}
          secondary={`${j.headcount} opening${j.headcount === 1 ? "" : "s"}${j.departmentName ? ` · ${j.departmentName}` : ""}`}
          aside={
            <span
              className={`status-pill ${
                j.status === "OPEN" ? "status-approved" : j.status === "REJECTED" ? "status-rejected" : "status-pending"
              }`}
            >
              {JOB_STATUS_LABEL[j.status] ?? j.status}
            </span>
          }
        />
      ))}
    </ListCard>
  </div>
</div>
    </>,
  );
}
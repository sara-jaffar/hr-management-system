import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import {
  DashHeader,
  InterviewRows,
  LeaveRows,
  ListCard,
  OfferRows,
  PipelineCard,
  Row,
  StatStrip,
  TaskList,
  firstName,
  formatLongDate,
  type Task,
} from "@/components/dashboard/overview-ui";
import { getHrOverview } from "@/lib/dashboard-queries";

export const instant = false;

const STAGE_LABEL: Record<string, string> = {
  SUGGESTED: "Suggested",
  SHORTLISTED: "Shortlisted",
  INTERVIEWING: "Interviewing",
  OFFERED: "Offered",
  HIRED: "Hired",
};

export default async function HrDashboardPage() {
  const d = await getHrOverview();
  const a = d.attendance;

  const tasks: Task[] = [
    { count: d.leave.pending, title: "Review leave requests", detail: "Waiting for a decision", href: "/leave?tab=all&status=PENDING" },
    { count: d.recruitment.requested, title: "Decide on job requests", detail: "Managers are waiting for approval", href: "/recruitment" },
    { count: d.recruitment.inbox.candidates, title: "Confirm proposed interview times", detail: "Manager times are waiting for your decision", href: "/recruitment/review" },
    { count: d.recruitment.overdueInterviews, title: "Add interview feedback", detail: "Interviews held without feedback", href: "/recruitment/interviews", urgent: true },
    { count: d.recruitment.inbox.offers, title: "Decide on an offer", detail: "Interview finished, no offer made yet", href: "/recruitment" },
    { count: d.recruitment.inbox.pendingOffers, title: "Follow up on sent offers", detail: "Check your inbox, then hire or mark as declined", href: "/recruitment" },
    { count: a.notRecorded, title: "Record today's attendance", detail: "Active employees without a record", href: "/attendance" },
    { count: d.people.departmentsWithoutManager, title: "Assign department managers", href: "/admin/departments" },
    { count: d.people.incompleteProfiles, title: "Incomplete employee profiles", href: "/employees" },
  ];

  return (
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

        <div className="page-content dash-page">
          <DashHeader
            title={`Good day, ${firstName(d.userName)}`}
            subtitle="Here is what needs your attention."
            date={formatLongDate(d.today)}
          />

          <StatStrip
            stats={[
              { label: "Headcount", value: d.headcount.total, hint: `${d.headcount.onLeave} on leave`, href: "/employees" },
              { label: "Present today", value: `${a.present + a.late}/${a.expected}`, hint: `${a.rate}% attendance`, href: "/attendance" },
              { label: "Pending leave", value: d.leave.pending, hint: "Awaiting decision", href: "/leave?tab=all&status=PENDING" },
              { label: "Open positions", value: d.recruitment.open, hint: `${d.recruitment.openHeadcount} planned hires`, href: "/recruitment" },
            ]}
          />

          <TaskList tasks={tasks} />

          <PipelineCard
            href="/recruitment"
            stages={d.recruitment.pipeline.map((p) => ({
              label: STAGE_LABEL[p.stage] ?? p.stage,
              count: p.count,
            }))}
          />

          <div className="dash-cols">
            <ListCard
              title="Offers awaiting a reply"
              href="/recruitment"
              isEmpty={d.recruitment.offersWaiting.length === 0}
              empty="No offers are waiting for an answer."
            >
              <OfferRows rows={d.recruitment.offersWaiting} />
            </ListCard>

            <ListCard
              title="Open jobs"
              href="/recruitment"
              isEmpty={d.recruitment.openJobList.length === 0}
              empty="No open positions."
            >
              {d.recruitment.openJobList.map((j) => (
                <Row
                  key={j.id}
                  primary={j.title}
                  secondary={`${j.department ?? "No department"} · ${j.headcount} opening${j.headcount === 1 ? "" : "s"}`}
                  aside={<>{j.candidates} candidate{j.candidates === 1 ? "" : "s"}</>}
                />
              ))}
            </ListCard>

            <ListCard
              title="Upcoming interviews"
              href="/recruitment/interviews"
              isEmpty={d.recruitment.upcomingInterviews.length === 0}
              empty="No interviews scheduled."
            >
              <InterviewRows rows={d.recruitment.upcomingInterviews} />
            </ListCard>

            <ListCard
              title="Out in the next 7 days"
              href="/leave?tab=all"
              isEmpty={d.leave.outList.length === 0}
              empty="Nobody is scheduled to be away."
            >
              <LeaveRows rows={d.leave.outList} showDepartment />
            </ListCard>
          </div>
        </div>
      </section>
    </main>
  );
}
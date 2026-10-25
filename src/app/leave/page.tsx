import Link from "next/link";
import { LeaveApprovalStepper } from "@/components/leave-approval-stepper";
import { LeaveCancelButton } from "@/components/leave-cancel-button";
import { LeaveDecisionButtons } from "@/components/leave-decision-buttons";
import { LeaveRequestForm } from "@/components/leave-request-form";
import { AppSidebar } from "@/components/app-sidebar";
import { listLeaveRequests } from "@/app/actions/leave";
import { requireSession } from "@/lib/auth-authorization";
import { formatLeaveDateRange } from "@/lib/leave-calendar";
import { prisma } from "@/lib/prisma";

export const instant = false;

type LeavePageProps = { searchParams: Promise<{ tab?: string; status?: string; departmentId?: string; from?: string; to?: string }> };

function tabsForRole(role: string) {
  if (role === "EMPLOYEE") return [{ id: "own", label: "My leave" }];
  if (role === "MANAGER") return [{ id: "own", label: "My leave" }, { id: "team", label: "Team requests" }];
  return [{ id: "own", label: "My leave" }, { id: "all", label: "All requests" }];
}

export default async function LeavePage({ searchParams }: LeavePageProps) {
  const session = await requireSession();
  const params = await searchParams;
  const tabs = tabsForRole(session.user.role);
  const tab = tabs.some((item) => item.id === params.tab) ? params.tab! : "own";
  const result = await listLeaveRequests({ view: tab, status: params.status ?? "ALL", departmentId: params.departmentId, from: params.from, to: params.to });
  const departments = session.user.role === "HR_ADMIN" ? await prisma.department.findMany({ where: { deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];

  if (!result.ok) {
    return <main className="app-shell"><AppSidebar activePage="leave" /><section className="main-area"><div className="page-content"><div className="leave-error-banner" role="alert"><strong>Leave requests could not be loaded</strong><p>{result.message}</p><Link className="secondary-button" href="/leave">Try again</Link></div></div></section></main>;
  }

  const { requests, balance } = result.data;
  const waitingForViewer = requests.filter((request) => request.canApprove).length;
  const onLeaveToday = requests.filter((request) => request.status === "APPROVED" && request.startDate <= new Date().toISOString().slice(0, 10) && request.endDate >= new Date().toISOString().slice(0, 10)).length;
  const approvedThisMonth = requests.filter((request) => request.status === "APPROVED" && request.startDate.slice(0, 7) === new Date().toISOString().slice(0, 7)).length;
  const query = (nextTab: string) => `/leave?tab=${nextTab}`;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const summaryLinks = {
    pending: `/leave?tab=${tab}&status=PENDING`,
    today: `/leave?tab=${tab}&status=APPROVED&from=${today}&to=${today}`,
    month: `/leave?tab=${tab}&status=APPROVED&from=${monthStart}&to=${today}`,
  };

  return (
    <main className="app-shell">
      <AppSidebar activePage="leave" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Leave</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading"><div><p className="eyebrow">TIME OFF</p><h1>Leave management</h1><p className="page-subtitle">Plan time away, follow approval stages, and keep balances clear.</p></div><Link className="primary-button" href={tab === "own" ? "#request-leave" : "/leave?tab=own#request-leave"}>Request leave</Link></div>
          <nav className="leave-tabs" aria-label="Leave views">{tabs.map((item) => <Link className={item.id === tab ? "leave-tab active" : "leave-tab"} href={query(item.id)} key={item.id}>{item.label}</Link>)}</nav>
          <section className="leave-summary-strip" aria-label="Leave summary"><Link href={summaryLinks.pending}><span>Pending for me</span><strong>{waitingForViewer}</strong><small>View pending requests</small></Link><Link href={summaryLinks.today}><span>On leave today</span><strong>{onLeaveToday}</strong><small>View today&apos;s leave</small></Link><Link href={summaryLinks.month}><span>Approved this month</span><strong>{approvedThisMonth}</strong><small>View approved requests</small></Link></section>
          {tab === "own" ? (
            <section className="leave-balance-grid">
              <article className="leave-balance-card compact annual-used-card"><div><span>Annual used</span><strong>{balance?.used ?? 0}<small>/30 days</small></strong></div><div className="annual-progress" aria-label={`${balance?.used ?? 0} of 30 annual leave days used`}><span style={{ width: `${Math.min(100, ((balance?.used ?? 0) / 30) * 100)}%` }} /></div><small>{balance?.remaining ?? 30} days remaining · {balance?.pending ?? 0} pending</small></article>
            </section>
          ) : null}
          {tab === "own" ? <section className="panel leave-request-panel" id="request-leave"><div className="panel-heading"><div><p className="eyebrow">NEW REQUEST</p><h2>Request leave</h2><p>Sick leave is tracked separately. Other leave types use your annual balance.</p></div></div><LeaveRequestForm /></section> : null}
          {tab === "all" ? <form className="leave-filters" method="get"><input name="tab" type="hidden" value="all" /><label>Status<select defaultValue={params.status ?? "ALL"} name="status"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="CANCELLED">Cancelled</option></select></label><label>Department<select defaultValue={params.departmentId ?? ""} name="departmentId"><option value="">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label><label>From<input defaultValue={params.from} name="from" type="date" /></label><label>To<input defaultValue={params.to} name="to" type="date" /></label><button className="secondary-button" type="submit">Apply filters</button></form> : null}
          <section className="panel workflow-table-panel"><div className="workflow-table-toolbar"><div><p className="eyebrow">REQUESTS</p><h2>{tabs.find((item) => item.id === tab)?.label}</h2><p>{requests.length} request{requests.length === 1 ? "" : "s"}</p></div></div><div className="table-scroll"><table className="directory-table leave-table"><thead><tr><th>Employee</th><th>Leave type</th><th>Dates</th><th>Reason</th><th>Status</th><th>Approval stages</th><th>Action</th></tr></thead><tbody>{requests.map((request) => <tr key={request.id}><td><strong>{request.employeeName}</strong><small>{request.employeeRole.replace("_", " ")} · {request.departmentName}</small></td><td><span className="leave-type-tag">{request.type}</span></td><td className="tabular">{formatLeaveDateRange(request.startDate, request.endDate, request.days)}</td><td>{request.reason ? <span className="reason-truncate" title={request.reason}>{request.reason}</span> : <span className="reason-hidden">Restricted</span>}</td><td><span className={`status-pill status-${request.status.toLowerCase()}`}>{request.status}</span></td><td><LeaveApprovalStepper approvals={request.approvals} /></td><td>{request.canApprove ? <LeaveDecisionButtons id={request.id} /> : request.canCancel ? <LeaveCancelButton id={request.id} /> : <span className="action-reason">{request.actionReason}</span>}</td></tr>)}{requests.length === 0 ? <tr><td className="leave-empty" colSpan={7}><strong>No leave requests in this view</strong><span>When requests are created, their approval stages will appear here.</span></td></tr> : null}</tbody></table></div></section>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";
import { LeaveDecisionButtons } from "@/components/leave-decision-buttons";
import { LeaveRequestForm } from "@/components/leave-request-form";
import { AppSidebar } from "@/components/app-sidebar";
import { listLeaveRequests } from "@/app/actions/leave";
import { requireSession } from "@/lib/auth-authorization";

export const instant = false;

export default async function LeavePage() {
  const session = await requireSession();
  const { requests, annualLeaveRemaining } = await listLeaveRequests();
  const canSubmit = session.user.role === "EMPLOYEE" || session.user.role === "MANAGER";

  return (
    <main className="app-shell">
      <AppSidebar activePage="leave" />
      <section className="main-area">
        <header className="topbar"><div className="breadcrumbs"><Link href="/">Workspace</Link><span className="breadcrumb-divider">/</span><strong>Leave</strong></div></header>
        <div className="page-content workflow-page">
          <div className="workflow-heading"><div><p className="eyebrow">TIME OFF</p><h1>Leave management</h1><p className="page-subtitle">Submit requests and keep every approval visible.</p></div></div>
          <section className="leave-balance-card"><div><p className="eyebrow">ANNUAL ALLOWANCE</p><h2>{annualLeaveRemaining}<span>/30</span></h2><p>Annual leave days remaining in {new Date().getUTCFullYear()}</p></div><div className="leave-balance-track"><span style={{ width: `${(annualLeaveRemaining / 30) * 100}%` }} /></div><small>Sick leave is tracked separately and does not reduce this balance.</small></section>
          {canSubmit ? <section className="panel leave-request-panel"><div className="panel-heading"><div><h2>Request time off</h2><p>{session.user.role === "MANAGER" ? "Your request only needs HR approval." : "Employee requests need both manager and HR approval."}</p></div></div><LeaveRequestForm /></section> : null}
          <section className="panel workflow-table-panel"><div className="workflow-table-toolbar"><div><h2>Requests</h2><p>{requests.length} request{requests.length === 1 ? "" : "s"} · Annual balance is 30 days per employee</p></div></div><div className="table-scroll"><table className="directory-table"><thead><tr><th>Employee</th><th>Leave type</th><th>Dates</th><th>Reason</th><th>Status</th><th>Approval stage</th><th>Action</th></tr></thead><tbody>{requests.map((request) => <tr key={request.id}><td><strong>{request.employeeName}</strong><small>{request.employeeRole}</small></td><td><span className="leave-type-chip">{request.leaveTypeLabel}</span></td><td>{request.startDate} – {request.endDate}</td><td>{request.reason}</td><td><span className={`status-pill status-${request.status.toLowerCase()}`}>{request.status}</span></td><td><small>Manager: {request.managerLabel}</small><small>HR: {request.hrLabel}</small></td><td>{request.canApproveManager || request.canApproveHr ? <LeaveDecisionButtons id={request.id} /> : <span className="admin-muted-action">No action</span>}</td></tr>)}{requests.length === 0 ? <tr><td colSpan={7}>No leave requests yet.</td></tr> : null}</tbody></table></div></section>
        </div>
      </section>
    </main>
  );
}

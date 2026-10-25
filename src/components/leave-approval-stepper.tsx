import { Check, Clock3, X } from "lucide-react";

type ApprovalStep = {
  stage: string;
  status: string;
  label: string;
  approverName: string;
  decidedAt: string | null;
};

export function LeaveApprovalStepper({ approvals }: { approvals: readonly ApprovalStep[] }) {
  return (
    <div className="leave-stepper" aria-label="Approval stages">
      {approvals.map((approval) => {
        const Icon = approval.status === "APPROVED" ? Check : approval.status === "REJECTED" ? X : Clock3;
        return <div className={`leave-step leave-step-${approval.status.toLowerCase()}`} key={approval.stage}><Icon size={14} aria-hidden="true" /><span><strong>{approval.stage}</strong><small>{approval.label}{approval.status !== "PENDING" ? ` · ${approval.approverName}${approval.decidedAt ? ` · ${new Date(approval.decidedAt).toLocaleDateString("en-GB")}` : ""}` : ""}</small></span></div>;
      })}
    </div>
  );
}

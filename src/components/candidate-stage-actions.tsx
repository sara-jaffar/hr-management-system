"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserCheck, UserMinus, UserX, Undo2 } from "lucide-react";
import { setApplicationStage } from "@/app/actions/recruitment";
import { ActionDialog } from "@/components/action-dialog";
import { ActionButton } from "@/components/row-actions";
import type { ApplicationStage } from "@/generated/prisma/enums";

type Props = {
  matchId: string;
  stage: ApplicationStage;
  name: string;
  jobOpen: boolean;
  /** "icon" for table rows, "full" (default) for the candidate page. */
  variant?: "icon" | "full";
};

type Target = "SUGGESTED" | "SHORTLISTED" | "REJECTED" | "WITHDRAWN";

export function CandidateStageActions({ matchId, stage, name, jobOpen, variant = "full" }: Props) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"reject" | "withdraw" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(to: Target, note?: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await setApplicationStage(matchId, to, note);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setDialog(null);
      router.refresh();
    });
  }

  function closeDialog() {
    setDialog(null);
    setMessage(null);
  }

  const canShortlist = stage === "SUGGESTED" && jobOpen;
  const canUnshortlist = stage === "SHORTLISTED";
  const canReject = stage === "SUGGESTED" || stage === "SHORTLISTED" || stage === "INTERVIEWING" || stage === "OFFERED";
  const canWithdraw = stage === "OFFERED";

  // Interview, offer and hire have their own panels, so nothing else to show for the rest.
  if (!canShortlist && !canUnshortlist && !canReject && !canWithdraw) {
    return variant === "icon" ? null : <span className="cv-muted">No actions available</span>;
  }

  return (
    <>
      <div className="stage-actions">
        {canShortlist ? (
          <ActionButton
            variant={variant}
            tone="primary"
            icon={UserCheck}
            label={`Shortlist ${name}`}
            text={pending ? "Working..." : "Shortlist"}
            disabled={pending}
            onClick={() => move("SHORTLISTED")}
          />
        ) : null}
        {canUnshortlist ? (
          <ActionButton
            variant={variant}
            icon={UserMinus}
            label={`Remove ${name} from the shortlist`}
            text={pending ? "Working..." : "Unshortlist"}
            disabled={pending}
            onClick={() => move("SUGGESTED")}
          />
        ) : null}
        {canWithdraw ? (
          <ActionButton
            variant={variant}
            icon={Undo2}
            label={`${name} declined the offer`}
            text="Declined offer"
            disabled={pending}
            onClick={() => setDialog("withdraw")}
          />
        ) : null}
        {canReject ? (
          <ActionButton
            variant={variant}
            tone="danger"
            icon={UserX}
            label={`Reject ${name}`}
            text="Reject"
            disabled={pending}
            onClick={() => setDialog("reject")}
          />
        ) : null}
        {message && !dialog ? <span className="cv-message" role="status">{message}</span> : null}
      </div>

      {dialog === "reject" ? (
        <ActionDialog
          title={`Reject ${name}?`}
          description="They will be moved to Rejected. The reason is saved in their history and is not sent to the candidate."
          reasonLabel="Reason for rejecting"
          reasonPlaceholder="For example: missing required backend experience"
          confirmLabel="Reject candidate"
          pendingLabel="Rejecting..."
          tone="danger"
          pending={pending}
          error={message}
          onConfirm={(reason) => move("REJECTED", reason)}
          onClose={closeDialog}
        />
      ) : null}

      {dialog === "withdraw" ? (
        <ActionDialog
          title="Mark offer as declined?"
          description={`This records that ${name} declined the offer and closes their application.`}
          confirmLabel="Mark as declined"
          pending={pending}
          error={message}
          onConfirm={() => move("WITHDRAWN", "Candidate declined the offer")}
          onClose={closeDialog}
        />
      ) : null}
    </>
  );
}
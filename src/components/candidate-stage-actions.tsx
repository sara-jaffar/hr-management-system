"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, UserCheck, UserMinus, UserX, Undo2 } from "lucide-react";
import { cancelOffer, reopenApplication } from "@/app/actions/offer";
import { setApplicationStage } from "@/app/actions/recruitment";
import { ActionDialog } from "@/components/action-dialog";
import { ActionButton } from "@/components/row-actions";
import type { ApplicationStage } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/recruitment-failure";

type Props = {
  matchId: string;
  stage: ApplicationStage;
  name: string;
  jobOpen: boolean;
  /** "icon" for table rows, "full" (default) for the candidate page. */
  variant?: "icon" | "full";
};

export function CandidateStageActions({ matchId, stage, name, jobOpen, variant = "full" }: Props) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"reject" | "cancelOffer" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult<null>>, onDone?: () => void) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setDialog(null);
      // Updates the sidebar circle right away.
      window.dispatchEvent(new Event("recruitment-changed"));
      if (onDone) onDone();
      else router.refresh();
    });
  }

  function closeDialog() {
    setDialog(null);
    setMessage(null);
  }

  const canShortlist = stage === "SUGGESTED" && jobOpen;
  const canUnshortlist = stage === "SHORTLISTED";
  const canCancelOffer = stage === "OFFERED";
  const canReject = stage === "SUGGESTED" || stage === "SHORTLISTED" || stage === "INTERVIEWING" || stage === "OFFERED";
  const canReopen = (stage === "REJECTED" || stage === "WITHDRAWN") && jobOpen;

  // Interview, offer response and hire have their own panels, so nothing else to show for the rest.
  if (!canShortlist && !canUnshortlist && !canCancelOffer && !canReject && !canReopen) {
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
            onClick={() => run(() => setApplicationStage(matchId, "SHORTLISTED"))}
          />
        ) : null}
        {canUnshortlist ? (
          <ActionButton
            variant={variant}
            icon={UserMinus}
            label={`Remove ${name} from the shortlist`}
            text={pending ? "Working..." : "Unshortlist"}
            disabled={pending}
            onClick={() =>
              run(
                () => setApplicationStage(matchId, "SUGGESTED"),
                // An unshortlisted candidate no longer has a page here, so go back to the list.
                variant === "full" ? () => router.push("/recruitment/review") : undefined,
              )
            }
          />
        ) : null}
        {canReopen ? (
          <ActionButton
            variant={variant}
            tone="primary"
            icon={RotateCcw}
            label={`Reopen ${name}'s application`}
            text={pending ? "Working..." : "Reopen"}
            disabled={pending}
            onClick={() => run(() => reopenApplication(matchId))}
          />
        ) : null}
        {canCancelOffer ? (
          <ActionButton
            variant={variant}
            icon={Undo2}
            label={`Cancel the offer to ${name}`}
            text="Cancel offer"
            disabled={pending}
            onClick={() => setDialog("cancelOffer")}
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
          description="They will be moved to Rejected. The reason is saved in their history and is not sent to the candidate. You can reopen the application later."
          reasonLabel="Reason for rejecting"
          reasonPlaceholder="For example: missing required backend experience"
          confirmLabel="Reject candidate"
          pendingLabel="Rejecting..."
          tone="danger"
          pending={pending}
          error={message}
          onConfirm={(reason) => run(() => setApplicationStage(matchId, "REJECTED", reason))}
          onClose={closeDialog}
        />
      ) : null}

      {dialog === "cancelOffer" ? (
        <ActionDialog
          title="Cancel this offer?"
          description={`${name} goes back to Interviewing. The interview feedback is kept, so you can make an offer again.`}
          confirmLabel="Cancel offer"
          pendingLabel="Cancelling..."
          pending={pending}
          error={message}
          onConfirm={() => run(() => cancelOffer(matchId))}
          onClose={closeDialog}
        />
      ) : null}
    </>
  );
}
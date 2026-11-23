"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { makeOffer } from "@/app/actions/offer";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Props = {
  matchId: string;
  name: string;
  hasEmail: boolean;
  disabled?: boolean;
};

export function MakeOfferButton({ matchId, name, hasEmail, disabled = false }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    if (pending) return;
    setOpen(false);
    setError(null);
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await makeOffer({ matchId });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      // The sidebar badge listens for this, so it updates now instead of in up to 30 seconds.
      window.dispatchEvent(new Event("recruitment-changed"));
      router.refresh();
    });
  }

  return (
    <>
      <button
        className="primary-button"
        type="button"
        disabled={disabled || !hasEmail}
        title={!hasEmail ? "This candidate has no email address on their CV." : undefined}
        onClick={() => setOpen(true)}
      >
        Make an offer
      </button>

      <ConfirmDialog
        open={open}
        title={`Make an offer to ${name}?`}
        confirmLabel="Yes, make offer"
        pendingLabel="Saving..."
        cancelLabel="Cancel"
        pending={pending}
        onConfirm={confirm}
        onCancel={close}
      >
        <p>
          This moves <strong>{name}</strong> to Offered. The offer email then appears on this page, where you can
          review, edit and send it (in development it is printed in the server console). When they reply yes, you
          can hire them from this page, which creates their one-time setup link.
        </p>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </ConfirmDialog>
    </>
  );
}
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deactivateEmployee } from "@/app/actions/employees";

export function DeactivateEmployeeButton({ employeeId }: { employeeId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDeactivate() {
    const reason = window.prompt("Reason for deactivating this account (required):");
    if (!reason || reason.trim().length < 3) return;
    setIsPending(true);
    setError(null);
    try {
      await deactivateEmployee({ id: employeeId, reason });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to deactivate this employee.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <span className="admin-row-action">
      <button className="table-action-link danger" disabled={isPending} onClick={handleDeactivate} type="button">
        {isPending ? "Deactivating..." : "Deactivate"}
      </button>
      {error ? <small className="admin-inline-error">{error}</small> : null}
    </span>
  );
}
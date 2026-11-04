"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deactivateEmployee } from "@/app/actions/employees";

export function DeactivateEmployeeButton({ employeeId }: { employeeId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDeactivate() {
    if (!window.confirm("Deactivate this employee account?")) return;
    setIsPending(true);
    setError(null);
    try {
      await deactivateEmployee({ id: employeeId });
      router.refresh();
    } catch {
      setError("Unable to deactivate this employee.");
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

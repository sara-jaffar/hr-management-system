"use client";

import { useCallback, useEffect, useState } from "react";
import { loadPayroll, PAYROLL_STORAGE_KEY, persistPayroll } from "@/lib/payroll";
import type { PayrollRecord } from "@/lib/payroll";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Payroll data could not be accessed.";
}

export function usePayroll() {
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    try {
      setRecords(loadPayroll());
      setError("");
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(refresh, 0);
    function handleStorage(event: StorageEvent) {
      if (event.key === PAYROLL_STORAGE_KEY || event.key === null) refresh();
    }
    window.addEventListener("storage", handleStorage);
    return () => {
      window.clearTimeout(initialLoad);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);

  const save = useCallback((nextRecords: PayrollRecord[]) => {
    try {
      persistPayroll(nextRecords);
      setRecords(nextRecords);
      setError("");
      return true;
    } catch (saveError) {
      setError(errorMessage(saveError));
      return false;
    }
  }, []);

  return { records, isLoading, error, save };
}

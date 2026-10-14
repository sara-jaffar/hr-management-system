"use client";

import { useCallback, useEffect, useState } from "react";
import {
  EMPLOYEE_STORAGE_KEY,
  INITIAL_EMPLOYEES,
  loadEmployees,
  persistEmployees,
} from "@/lib/employees";
import type { Employee } from "@/lib/employees";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "The employee directory could not be accessed.";
}

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    try {
      setEmployees(loadEmployees());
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
      if (event.key === EMPLOYEE_STORAGE_KEY || event.key === null) refresh();
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.clearTimeout(initialLoad);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);

  const save = useCallback((nextEmployees: Employee[]) => {
    try {
      persistEmployees(nextEmployees);
      setEmployees(nextEmployees);
      setError("");
      return true;
    } catch (saveError) {
      setError(errorMessage(saveError));
      return false;
    }
  }, []);

  const reset = useCallback(() => {
    const initialEmployees = INITIAL_EMPLOYEES.map((employee) => ({ ...employee }));
    return save(initialEmployees);
  }, [save]);

  return { employees, isLoading, error, save, reset };
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { listEmployees } from "@/app/actions/employees";
import type { Employee } from "@/lib/employees";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "The employee directory could not be accessed.";
}

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await listEmployees({ page: 1, pageSize: 100 });
      setEmployees(
        result.employees.map((employee) => ({
          id: employee.id,
          name: employee.user.name,
          email: employee.user.email,
          role: employee.position.title,
          department: employee.department.name,
          status:
            employee.status === "ACTIVE"
              ? "Active"
              : employee.status === "ON_LEAVE"
                ? "On leave"
                : "Inactive",
          employmentType: "Full-time" as const,
          startDate: employee.startDate,
          phone: employee.phone ?? "",
        })),
      );
      setError("");
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [refresh]);

  return { employees, isLoading, error, refresh };
}

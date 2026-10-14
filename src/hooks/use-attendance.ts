"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ATTENDANCE_STORAGE_KEY,
  loadAttendance,
  persistAttendance,
} from "@/lib/attendance";
import type { AttendanceRecord } from "@/lib/attendance";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Attendance data could not be accessed.";
}

export function useAttendance() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    try {
      setRecords(loadAttendance());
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
      if (event.key === ATTENDANCE_STORAGE_KEY || event.key === null) refresh();
    }
    window.addEventListener("storage", handleStorage);
    return () => {
      window.clearTimeout(initialLoad);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);

  const save = useCallback((nextRecords: AttendanceRecord[]) => {
    try {
      persistAttendance(nextRecords);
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

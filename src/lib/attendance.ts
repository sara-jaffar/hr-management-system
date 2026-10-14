export const ATTENDANCE_STORAGE_KEY = "peoplewise.attendance.v1";

export const ATTENDANCE_STATUSES = [
  "Not recorded",
  "Present",
  "Late",
  "Absent",
  "On leave",
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export type AttendanceRecord = {
  date: string;
  employeeId: string;
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  note: string;
};

function isAttendanceRecord(value: unknown): value is AttendanceRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.date === "string" &&
    typeof record.employeeId === "string" &&
    ATTENDANCE_STATUSES.some((status) => status === record.status) &&
    typeof record.checkIn === "string" &&
    typeof record.checkOut === "string" &&
    typeof record.note === "string"
  );
}

export function loadAttendance(): AttendanceRecord[] {
  const stored = window.localStorage.getItem(ATTENDANCE_STORAGE_KEY);
  if (stored === null) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isAttendanceRecord)) {
    throw new Error("Saved attendance data is invalid. Clear the saved attendance and try again.");
  }
  return parsed;
}

export function persistAttendance(records: AttendanceRecord[]): void {
  window.localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(records));
}

export function localDateString(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const PAYROLL_STORAGE_KEY = "peoplewise.payroll.v1";

export const PAYROLL_STATUSES = ["Draft", "Approved", "Paid"] as const;
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number];

export type PayrollRecord = {
  employeeId: string;
  period: string;
  basePayCents: number;
  bonusCents: number;
  deductionsCents: number;
  status: PayrollStatus;
};

function isPayrollRecord(value: unknown): value is PayrollRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.employeeId === "string" &&
    typeof record.period === "string" &&
    Number.isSafeInteger(record.basePayCents) &&
    Number.isSafeInteger(record.bonusCents) &&
    Number.isSafeInteger(record.deductionsCents) &&
    PAYROLL_STATUSES.some((status) => status === record.status)
  );
}

export function loadPayroll(): PayrollRecord[] {
  const stored = window.localStorage.getItem(PAYROLL_STORAGE_KEY);
  if (stored === null) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed) || !parsed.every(isPayrollRecord)) {
    throw new Error("Saved payroll data is invalid. Clear the saved payroll and try again.");
  }
  return parsed;
}

export function persistPayroll(records: PayrollRecord[]): void {
  window.localStorage.setItem(PAYROLL_STORAGE_KEY, JSON.stringify(records));
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function parseMoneyToCents(value: string): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) return null;
  return Math.round(amount * 100);
}

export const CURRENCY_DECIMALS = {
  BHD: 3,
  EUR: 2,
  GBP: 2,
  JPY: 0,
  USD: 2,
} as const;

export type CurrencyCode = keyof typeof CURRENCY_DECIMALS;

export type PayrollLine = {
  label: string;
  amountMinorUnits: number;
};

export type PayrollCalculationInput = {
  currency: CurrencyCode;
  baseSalaryMinorUnits: number;
  allowances: readonly PayrollLine[];
  deductions: readonly PayrollLine[];
};

export type PayrollCalculation = {
  currency: CurrencyCode;
  baseSalaryMinorUnits: number;
  allowanceTotalMinorUnits: number;
  grossMinorUnits: number;
  deductionTotalMinorUnits: number;
  netMinorUnits: number;
  items: readonly (PayrollLine & { kind: "BASE_SALARY" | "ALLOWANCE" | "DEDUCTION" })[];
};

function validateAmount(amount: number, label: string): void {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error(`${label} must be a non-negative integer minor-unit amount.`);
  }
}

function sumLines(lines: readonly PayrollLine[], kind: "allowance" | "deduction"): number {
  return lines.reduce((total, line) => {
    validateAmount(line.amountMinorUnits, `${kind} "${line.label}"`);
    const next = total + line.amountMinorUnits;
    if (!Number.isSafeInteger(next)) {
      throw new Error("Payroll total exceeds the safe integer limit.");
    }
    return next;
  }, 0);
}

export function calculatePayroll(input: PayrollCalculationInput): PayrollCalculation {
  validateAmount(input.baseSalaryMinorUnits, "Base salary");
  const allowanceTotalMinorUnits = sumLines(input.allowances, "allowance");
  const deductionTotalMinorUnits = sumLines(input.deductions, "deduction");
  const grossMinorUnits = input.baseSalaryMinorUnits + allowanceTotalMinorUnits;
  const netMinorUnits = grossMinorUnits - deductionTotalMinorUnits;

  if (!Number.isSafeInteger(grossMinorUnits) || !Number.isSafeInteger(netMinorUnits)) {
    throw new Error("Payroll total exceeds the safe integer limit.");
  }
  if (netMinorUnits < 0) {
    throw new Error("Deductions cannot exceed gross pay.");
  }

  return {
    currency: input.currency,
    baseSalaryMinorUnits: input.baseSalaryMinorUnits,
    allowanceTotalMinorUnits,
    grossMinorUnits,
    deductionTotalMinorUnits,
    netMinorUnits,
    items: [
      { kind: "BASE_SALARY", label: "Base salary", amountMinorUnits: input.baseSalaryMinorUnits },
      ...input.allowances.map((line) => ({ ...line, kind: "ALLOWANCE" as const })),
      ...input.deductions.map((line) => ({ ...line, kind: "DEDUCTION" as const })),
    ],
  };
}

export function formatMinorUnits(amountMinorUnits: number, currency: CurrencyCode): string {
  validateAmount(amountMinorUnits, "Amount");
  const decimals = CURRENCY_DECIMALS[currency];
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amountMinorUnits / 10 ** decimals);
}

import { describe, expect, it } from "vitest";
import {
  calculatePayroll,
  formatMinorUnits,
} from "./payroll-calculation";

describe("calculatePayroll", () => {
  it("calculates gross as base salary plus allowances and net after deductions", () => {
    const result = calculatePayroll({
      currency: "USD",
      baseSalaryMinorUnits: 250000,
      allowances: [
        { label: "Transport", amountMinorUnits: 25000 },
        { label: "Meal", amountMinorUnits: 10000 },
      ],
      deductions: [{ label: "Benefits", amountMinorUnits: 15000 }],
    });

    expect(result.grossMinorUnits).toBe(285000);
    expect(result.deductionTotalMinorUnits).toBe(15000);
    expect(result.netMinorUnits).toBe(270000);
    expect(result.items).toHaveLength(4);
  });

  it("supports currencies with three decimal places", () => {
    expect(formatMinorUnits(1234567, "BHD")).toBe("BHD 1,234.567");
  });

  it("rejects negative amounts and deductions above gross", () => {
    expect(() =>
      calculatePayroll({
        currency: "USD",
        baseSalaryMinorUnits: -1,
        allowances: [],
        deductions: [],
      }),
    ).toThrow("Base salary must be a non-negative integer minor-unit amount.");

    expect(() =>
      calculatePayroll({
        currency: "USD",
        baseSalaryMinorUnits: 100,
        allowances: [],
        deductions: [{ label: "Tax", amountMinorUnits: 101 }],
      }),
    ).toThrow("Deductions cannot exceed gross pay.");
  });
});

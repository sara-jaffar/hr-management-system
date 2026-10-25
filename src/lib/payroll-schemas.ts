import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");

export const currencySchema = z.literal("BHD");

export const payrollLineSchema = z.object({
  label: z.string().trim().min(1).max(100),
  amountMinorUnits: z.number().int().nonnegative(),
});

export const salaryStructureSchema = z.object({
  employeeId: z.string().uuid(),
  baseSalaryMinorUnits: z.number().int().nonnegative(),
  currency: currencySchema,
  effectiveFrom: dateString,
  effectiveTo: dateString.nullable().optional(),
});

export const payrollRunSchema = z.object({
  month: dateString,
  employees: z.array(
    z.object({
      employeeId: z.string().uuid(),
      allowances: z.array(payrollLineSchema).default([]),
      deductions: z.array(payrollLineSchema).default([]),
    }),
  ),
});

export const payrollMonthSchema = z.object({ month: dateString });
export const payrollRunIdSchema = z.object({ runId: z.string().uuid() });
export const salaryStructureListSchema = z.object({ employeeId: z.string().uuid().optional() });

export const payrollReversalSchema = z.object({
  payslipId: z.string().uuid(),
  amountMinorUnits: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500),
});

export type SalaryStructureInput = z.infer<typeof salaryStructureSchema>;
export type PayrollRunInput = z.infer<typeof payrollRunSchema>;
export type PayrollReversalInput = z.infer<typeof payrollReversalSchema>;

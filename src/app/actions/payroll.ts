"use server";

import { payrollRunIdSchema, salaryStructureListSchema } from "@/lib/payroll-schemas";
import { requirePermission } from "@/lib/auth-authorization";
import {
  createSalaryStructure,
  finalizePayroll,
  listOwnPayslips,
  listPayrollRuns,
  listSalaryStructures,
  reversePayslip,
  runPayroll,
} from "@/lib/payroll-service";

export async function createSalaryStructureAction(input: unknown) {
  const session = await requirePermission("payroll:run");
  return createSalaryStructure(session.user.id, input);
}

export async function listSalaryStructuresAction(input: unknown = {}) {
  const session = await requirePermission("payroll:view-all");
  const parsed = salaryStructureListSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid salary structure filter.");
  return listSalaryStructures(session.user.id, parsed.data.employeeId);
}

export async function runPayrollAction(input: unknown) {
  const session = await requirePermission("payroll:run");
  return runPayroll(session.user.id, input);
}

export async function finalizePayrollAction(input: unknown) {
  const session = await requirePermission("payroll:run");
  const parsed = payrollRunIdSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid payroll run identifier.");
  return finalizePayroll(session.user.id, parsed.data.runId);
}

export async function reversePayslipAction(input: unknown) {
  const session = await requirePermission("payroll:reverse");
  return reversePayslip(session.user.id, input);
}

export async function listOwnPayslipsAction() {
  const session = await requirePermission("payroll:view-own");
  return listOwnPayslips(session.user.id);
}

export async function listPayrollRunsAction() {
  const session = await requirePermission("payroll:view-all");
  return listPayrollRuns(session.user.id);
}

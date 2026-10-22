import { AuditAction, PayrollRunStatus, PayslipItemKind } from "@/generated/prisma/enums";
import {
  calculatePayroll,
  type CurrencyCode,
} from "@/lib/payroll-calculation";
import {
  currencySchema,
  payrollReversalSchema,
  payrollRunSchema,
  salaryStructureSchema,
  type PayrollReversalInput,
  type PayrollRunInput,
  type SalaryStructureInput,
} from "@/lib/payroll-schemas";
import { prisma } from "@/lib/prisma";

function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function serializeDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function serializePayslip<T extends {
  id: string;
  employeeId: string;
  currency: string;
  grossMinorUnits: number;
  totalDeductionsMinorUnits: number;
  netMinorUnits: number;
  createdAt: Date;
  payrollRun: { id: string; month: Date; status: PayrollRunStatus };
  items: { id: string; kind: PayslipItemKind; label: string; amountMinorUnits: number }[];
}>(
  payslip: T,
) {
  return {
    ...payslip,
    payrollRun: { ...payslip.payrollRun, month: serializeDate(payslip.payrollRun.month) },
    createdAt: payslip.createdAt.toISOString(),
  };
}

const payslipInclude = {
  payrollRun: { select: { id: true, month: true, status: true } },
  items: { select: { id: true, kind: true, label: true, amountMinorUnits: true }, orderBy: { createdAt: "asc" as const } },
} as const;

export async function createSalaryStructure(actorId: string, input: unknown) {
  const parsed = salaryStructureSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid salary structure.");
  const data: SalaryStructureInput = parsed.data;
  const effectiveFrom = dateOnly(data.effectiveFrom);
  const effectiveTo = data.effectiveTo ? dateOnly(data.effectiveTo) : null;
  if (effectiveTo && effectiveTo < effectiveFrom) {
    throw new Error("The salary end date must not be before the start date.");
  }

  return prisma.$transaction(async (transaction) => {
    const employee = await transaction.employee.findFirst({
      where: { id: data.employeeId, deletedAt: null },
      select: { id: true },
    });
    if (!employee) throw new Error("Employee was not found.");

    const structure = await transaction.salaryStructure.create({
      data: {
        employeeId: employee.id,
        baseSalaryMinorUnits: data.baseSalaryMinorUnits,
        currency: data.currency,
        effectiveFrom,
        effectiveTo,
        createdById: actorId,
      },
    });
    await transaction.auditLog.create({
      data: {
        action: AuditAction.PAYROLL_VIEWED,
        success: true,
        actorId,
        subjectId: employee.id,
        metadata: { event: "salary_structure_created", structureId: structure.id },
      },
    });
    return { ...structure, effectiveFrom: serializeDate(structure.effectiveFrom), effectiveTo: structure.effectiveTo ? serializeDate(structure.effectiveTo) : null };
  });
}

export async function listSalaryStructures(actorId: string, employeeId?: string) {
  const structures = await prisma.salaryStructure.findMany({
    where: { ...(employeeId ? { employeeId } : {}) },
    orderBy: [{ employeeId: "asc" }, { effectiveFrom: "desc" }],
    include: { employee: { select: { user: { select: { name: true, email: true } } } } },
  });
  await prisma.auditLog.create({
    data: {
      action: AuditAction.PAYROLL_VIEWED,
      success: true,
      actorId,
      metadata: { view: "salary_structures", employeeId: employeeId ?? null },
    },
  });
  return structures.map((structure) => ({
    ...structure,
    effectiveFrom: serializeDate(structure.effectiveFrom),
    effectiveTo: structure.effectiveTo ? serializeDate(structure.effectiveTo) : null,
  }));
}

export async function runPayroll(actorId: string, input: unknown) {
  const parsed = payrollRunSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid payroll run.");
  const data: PayrollRunInput = parsed.data;
  const month = dateOnly(data.month);
  const linesByEmployee = new Map(data.employees.map((entry) => [entry.employeeId, entry]));

  return prisma.$transaction(async (transaction) => {
    const run = await transaction.payrollRun.upsert({
      where: { month },
      create: { month, createdById: actorId, status: PayrollRunStatus.DRAFT },
      update: {},
    });
    const existingPayslips = await transaction.payslip.count({ where: { payrollRunId: run.id } });
    if (existingPayslips > 0) return run;
    const employees = await transaction.employee.findMany({
      where: { status: "ACTIVE", deletedAt: null },
      select: {
        id: true,
        salaryStructures: {
          where: {
            effectiveFrom: { lte: month },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: month } }],
          },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
        },
      },
    });

    for (const employee of employees) {
      const salary = employee.salaryStructures[0];
      if (!salary) continue;
      const lines = linesByEmployee.get(employee.id);
      const currency = currencySchema.safeParse(salary.currency);
      if (!currency.success) throw new Error("A salary structure has an unsupported currency.");
      const calculation = calculatePayroll({
        currency: currency.data as CurrencyCode,
        baseSalaryMinorUnits: salary.baseSalaryMinorUnits,
        allowances: lines?.allowances ?? [],
        deductions: lines?.deductions ?? [],
      });
      const payslip = await transaction.payslip.create({
        data: {
          payrollRunId: run.id,
          employeeId: employee.id,
          currency: calculation.currency,
          grossMinorUnits: calculation.grossMinorUnits,
          totalDeductionsMinorUnits: calculation.deductionTotalMinorUnits,
          netMinorUnits: calculation.netMinorUnits,
          items: { create: calculation.items.map((item) => ({ kind: item.kind, label: item.label, amountMinorUnits: item.amountMinorUnits })) },
        },
      });
      void payslip;
    }

    await transaction.auditLog.create({
      data: {
        action: AuditAction.PAYROLL_RUN_CREATED,
        success: true,
        actorId,
        subjectId: run.id,
        metadata: { month: data.month },
      },
    });
    return run;
  });
}

export async function finalizePayroll(actorId: string, runId: string) {
  return prisma.$transaction(async (transaction) => {
    const run = await transaction.payrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new Error("Payroll run was not found.");
    if (run.status !== PayrollRunStatus.DRAFT) throw new Error("Finalized payroll runs are locked.");
    const finalized = await transaction.payrollRun.update({
      where: { id: runId },
      data: { status: PayrollRunStatus.FINALIZED, finalizedById: actorId, finalizedAt: new Date() },
    });
    await transaction.auditLog.create({
      data: { action: AuditAction.PAYROLL_RUN_FINALIZED, success: true, actorId, subjectId: runId },
    });
    return finalized;
  });
}

export async function reversePayslip(actorId: string, input: unknown) {
  const parsed = payrollReversalSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid payroll reversal.");
  const data: PayrollReversalInput = parsed.data;
  return prisma.$transaction(async (transaction) => {
    const payslip = await transaction.payslip.findUnique({
      where: { id: data.payslipId },
      select: { id: true, payrollRun: { select: { status: true } } },
    });
    if (!payslip) throw new Error("Payslip was not found.");
    if (payslip.payrollRun.status !== PayrollRunStatus.FINALIZED) {
      throw new Error("Only finalized payroll can be reversed.");
    }
    const reversal = await transaction.payrollReversal.create({
      data: { payslipId: payslip.id, amountMinorUnits: data.amountMinorUnits, reason: data.reason, createdById: actorId },
    });
    await transaction.auditLog.create({
      data: { action: AuditAction.PAYROLL_REVERSAL_CREATED, success: true, actorId, subjectId: payslip.id, metadata: { reason: data.reason } },
    });
    return reversal;
  });
}

export async function listOwnPayslips(actorId: string) {
  const employee = await prisma.employee.findFirst({
    where: { userId: actorId, deletedAt: null },
    select: { id: true },
  });
  if (!employee) throw new Error("Your user account does not have an employee profile.");
  const payslips = await prisma.payslip.findMany({
    where: { employeeId: employee.id },
    include: payslipInclude,
    orderBy: { payrollRun: { month: "desc" } },
  });
  await prisma.auditLog.create({
    data: { action: AuditAction.PAYSLIP_VIEWED, success: true, actorId, metadata: { employeeId: employee.id } },
  });
  return payslips.map(serializePayslip);
}

export async function listPayrollRuns(actorId: string) {
  const runs = await prisma.payrollRun.findMany({
    include: { _count: { select: { payslips: true } } },
    orderBy: { month: "desc" },
  });
  await prisma.auditLog.create({
    data: { action: AuditAction.PAYROLL_VIEWED, success: true, actorId, metadata: { view: "payroll_runs" } },
  });
  return runs.map((run) => ({
    id: run.id,
    month: serializeDate(run.month),
    status: run.status,
    payslipCount: run._count.payslips,
    createdAt: run.createdAt.toISOString(),
    finalizedAt: run.finalizedAt?.toISOString() ?? null,
  }));
}

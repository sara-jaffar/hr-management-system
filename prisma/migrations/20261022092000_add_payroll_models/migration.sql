CREATE TYPE "PayrollRunStatus" AS ENUM ('DRAFT', 'FINALIZED');

CREATE TYPE "PayslipItemKind" AS ENUM ('BASE_SALARY', 'ALLOWANCE', 'DEDUCTION');

ALTER TYPE "AuditAction" ADD VALUE 'PAYROLL_RUN_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'PAYROLL_RUN_FINALIZED';
ALTER TYPE "AuditAction" ADD VALUE 'PAYROLL_VIEWED';
ALTER TYPE "AuditAction" ADD VALUE 'PAYSLIP_VIEWED';
ALTER TYPE "AuditAction" ADD VALUE 'PAYROLL_REVERSAL_CREATED';

CREATE TABLE "SalaryStructure" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "employeeId" UUID NOT NULL,
    "baseSalaryMinorUnits" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SalaryStructure_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollRun" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "month" DATE NOT NULL,
    "status" "PayrollRunStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT NOT NULL,
    "finalizedById" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PayrollRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payslip" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payrollRunId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "grossMinorUnits" INTEGER NOT NULL,
    "totalDeductionsMinorUnits" INTEGER NOT NULL,
    "netMinorUnits" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayslipItem" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payslipId" UUID NOT NULL,
    "kind" "PayslipItemKind" NOT NULL,
    "label" TEXT NOT NULL,
    "amountMinorUnits" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayslipItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollReversal" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payslipId" UUID NOT NULL,
    "amountMinorUnits" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayrollReversal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PayrollRun_month_key" ON "PayrollRun"("month");
CREATE INDEX "PayrollRun_status_idx" ON "PayrollRun"("status");
CREATE UNIQUE INDEX "Payslip_payrollRunId_employeeId_key" ON "Payslip"("payrollRunId", "employeeId");
CREATE INDEX "Payslip_employeeId_createdAt_idx" ON "Payslip"("employeeId", "createdAt");
CREATE INDEX "PayslipItem_payslipId_kind_idx" ON "PayslipItem"("payslipId", "kind");
CREATE INDEX "PayrollReversal_payslipId_createdAt_idx" ON "PayrollReversal"("payslipId", "createdAt");
CREATE INDEX "SalaryStructure_employeeId_effectiveFrom_idx" ON "SalaryStructure"("employeeId", "effectiveFrom");
CREATE INDEX "SalaryStructure_effectiveTo_idx" ON "SalaryStructure"("effectiveTo");

ALTER TABLE "SalaryStructure" ADD CONSTRAINT "SalaryStructure_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalaryStructure" ADD CONSTRAINT "SalaryStructure_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_finalizedById_fkey"
FOREIGN KEY ("finalizedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_payrollRunId_fkey"
FOREIGN KEY ("payrollRunId") REFERENCES "PayrollRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayslipItem" ADD CONSTRAINT "PayslipItem_payslipId_fkey"
FOREIGN KEY ("payslipId") REFERENCES "Payslip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollReversal" ADD CONSTRAINT "PayrollReversal_payslipId_fkey"
FOREIGN KEY ("payslipId") REFERENCES "Payslip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollReversal" ADD CONSTRAINT "PayrollReversal_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

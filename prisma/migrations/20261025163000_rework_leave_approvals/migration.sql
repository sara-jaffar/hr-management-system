ALTER TYPE "LeaveRequestStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'LEAVE_REQUESTED';
ALTER TYPE "AuditAction" ADD VALUE 'LEAVE_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'LEAVE_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE 'LEAVE_CANCELLED';
CREATE TYPE "LeaveApprovalStage" AS ENUM ('MANAGER', 'HR');

ALTER TABLE "LeaveRequest" RENAME COLUMN "leaveType" TO "type";
ALTER TABLE "LeaveRequest" ADD COLUMN "days" INTEGER;
ALTER TABLE "LeaveRequest" ADD COLUMN "cancelledAt" TIMESTAMP(3);
UPDATE "LeaveRequest" SET "days" = ("endDate" - "startDate") + 1;
ALTER TABLE "LeaveRequest" ALTER COLUMN "days" SET NOT NULL;

CREATE TABLE "LeaveApproval" (
  "id" UUID NOT NULL,
  "leaveRequestId" UUID NOT NULL,
  "stage" "LeaveApprovalStage" NOT NULL,
  "approverId" TEXT,
  "status" "LeaveApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "comment" VARCHAR(500),
  "decidedAt" TIMESTAMP(3),
  CONSTRAINT "LeaveApproval_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LeaveApproval_leaveRequestId_stage_key" ON "LeaveApproval"("leaveRequestId", "stage");
CREATE INDEX "LeaveApproval_approverId_status_idx" ON "LeaveApproval"("approverId", "status");
ALTER TABLE "LeaveApproval" ADD CONSTRAINT "LeaveApproval_leaveRequestId_fkey" FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveApproval" ADD CONSTRAINT "LeaveApproval_approverId_fkey" FOREIGN KEY ("approverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "LeaveApproval" ("id", "leaveRequestId", "stage", "approverId", "status", "decidedAt")
SELECT gen_random_uuid(), lr."id", 'MANAGER', lr."managerApprovedById", lr."managerApproval",
  CASE WHEN lr."managerApproval" <> 'PENDING' THEN lr."updatedAt" ELSE NULL END
FROM "LeaveRequest" lr
JOIN "Employee" e ON e."id" = lr."employeeId"
WHERE e."managerId" IS NOT NULL AND e."userId" NOT IN (SELECT "id" FROM "User" WHERE "role" = 'MANAGER');

INSERT INTO "LeaveApproval" ("id", "leaveRequestId", "stage", "approverId", "status", "decidedAt")
SELECT gen_random_uuid(), lr."id", 'HR', lr."hrApprovedById", lr."hrApproval",
  CASE WHEN lr."hrApproval" <> 'PENDING' THEN lr."updatedAt" ELSE NULL END
FROM "LeaveRequest" lr;

DROP INDEX IF EXISTS "LeaveRequest_employeeId_createdAt_idx";
DROP INDEX IF EXISTS "LeaveRequest_status_managerApproval_hrApproval_idx";
CREATE INDEX "LeaveRequest_employeeId_startDate_endDate_idx" ON "LeaveRequest"("employeeId", "startDate", "endDate");
CREATE INDEX "LeaveRequest_status_idx" ON "LeaveRequest"("status");
ALTER TABLE "LeaveRequest" DROP COLUMN "managerApproval";
ALTER TABLE "LeaveRequest" DROP COLUMN "hrApproval";
ALTER TABLE "LeaveRequest" DROP COLUMN "managerApprovedById";
ALTER TABLE "LeaveRequest" DROP COLUMN "hrApprovedById";

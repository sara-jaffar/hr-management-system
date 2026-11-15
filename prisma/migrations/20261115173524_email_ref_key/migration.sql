-- AlterTable
ALTER TABLE "EmailLog" ADD COLUMN     "refKey" VARCHAR(64);

-- CreateIndex
CREATE INDEX "EmailLog_refKey_status_idx" ON "EmailLog"("refKey", "status");

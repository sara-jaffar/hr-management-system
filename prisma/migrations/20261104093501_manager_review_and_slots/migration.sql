-- CreateEnum
CREATE TYPE "ManagerDecision" AS ENUM ('INTERESTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('PROPOSED', 'SELECTED', 'DISCARDED');

-- AlterTable
ALTER TABLE "JobMatch" ADD COLUMN     "managerDecidedAt" TIMESTAMP(3),
ADD COLUMN     "managerDecidedById" TEXT,
ADD COLUMN     "managerDecision" "ManagerDecision",
ADD COLUMN     "managerNote" VARCHAR(500),
ADD COLUMN     "scheduleNote" VARCHAR(500);

-- CreateTable
CREATE TABLE "InterviewSlot" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "proposedById" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 45,
    "mode" "InterviewMode" NOT NULL,
    "locationOrLink" VARCHAR(300),
    "status" "SlotStatus" NOT NULL DEFAULT 'PROPOSED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewSlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InterviewSlot_matchId_status_idx" ON "InterviewSlot"("matchId", "status");

-- AddForeignKey
ALTER TABLE "InterviewSlot" ADD CONSTRAINT "InterviewSlot_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "JobMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewSlot" ADD CONSTRAINT "InterviewSlot_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

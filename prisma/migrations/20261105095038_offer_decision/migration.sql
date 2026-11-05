-- CreateEnum
CREATE TYPE "OfferDecision" AS ENUM ('ACCEPTED', 'DECLINED');

-- AlterTable
ALTER TABLE "JobMatch" ADD COLUMN     "offerDecidedAt" TIMESTAMP(3),
ADD COLUMN     "offerDecidedById" TEXT,
ADD COLUMN     "offerDecision" "OfferDecision",
ADD COLUMN     "offerNote" VARCHAR(500);

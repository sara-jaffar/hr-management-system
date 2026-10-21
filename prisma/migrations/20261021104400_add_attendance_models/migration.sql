CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'ABSENT');

CREATE TYPE "AttendanceSource" AS ENUM ('SELF_SERVICE', 'MANUAL', 'IMPORT');

ALTER TYPE "AuditAction" ADD VALUE 'ATTENDANCE_CORRECTED';

ALTER TABLE "User"
ADD COLUMN "managerId" TEXT;

CREATE TABLE "AttendanceRecord" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "clockIn" TIMESTAMP(3),
    "clockOut" TIMESTAMP(3),
    "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
    "source" "AttendanceSource" NOT NULL DEFAULT 'SELF_SERVICE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkSchedule" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "mondayStart" TIME(3),
    "mondayEnd" TIME(3),
    "tuesdayStart" TIME(3),
    "tuesdayEnd" TIME(3),
    "wednesdayStart" TIME(3),
    "wednesdayEnd" TIME(3),
    "thursdayStart" TIME(3),
    "thursdayEnd" TIME(3),
    "fridayStart" TIME(3),
    "fridayEnd" TIME(3),
    "saturdayStart" TIME(3),
    "saturdayEnd" TIME(3),
    "sundayStart" TIME(3),
    "sundayEnd" TIME(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkSchedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WorkSchedule_employeeId_key" ON "WorkSchedule"("employeeId");
CREATE UNIQUE INDEX "AttendanceRecord_employeeId_date_key" ON "AttendanceRecord"("employeeId", "date");
CREATE INDEX "AttendanceRecord_date_idx" ON "AttendanceRecord"("date");
CREATE INDEX "AttendanceRecord_employeeId_date_idx" ON "AttendanceRecord"("employeeId", "date");
CREATE INDEX "User_managerId_idx" ON "User"("managerId");

ALTER TABLE "User"
ADD CONSTRAINT "User_managerId_fkey"
FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceRecord"
ADD CONSTRAINT "AttendanceRecord_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WorkSchedule"
ADD CONSTRAINT "WorkSchedule_employeeId_fkey"
FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

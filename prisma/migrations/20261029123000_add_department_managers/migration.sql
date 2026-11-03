ALTER TYPE "AuditAction" ADD VALUE 'DEPARTMENT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'DEPARTMENT_UPDATED';

ALTER TABLE "Department"
ADD COLUMN "managerId" UUID;

CREATE UNIQUE INDEX "Department_managerId_key" ON "Department"("managerId");

ALTER TABLE "Department"
ADD CONSTRAINT "Department_managerId_fkey"
FOREIGN KEY ("managerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

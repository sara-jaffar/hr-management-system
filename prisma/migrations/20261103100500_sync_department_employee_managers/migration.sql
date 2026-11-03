UPDATE "Employee" AS employee
SET "managerId" = department."managerId"
FROM "Department" AS department
WHERE employee."departmentId" = department."id"
  AND employee."deletedAt" IS NULL
  AND department."deletedAt" IS NULL
  AND department."managerId" IS NOT NULL
  AND employee."id" <> department."managerId";

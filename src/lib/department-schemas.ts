import { z } from "zod";

const uuidSchema = z.string().uuid("Enter a valid identifier.");

export const departmentSchema = z.object({
  name: z.string().trim().min(1, "A department name is required.").max(100, "Department name is too long."),
  description: z.string().trim().max(500, "Description is too long.").nullable().optional(),
  managerId: uuidSchema.nullable().optional(),
});

export const departmentIdSchema = z.object({ id: uuidSchema });
export const updateDepartmentSchema = departmentSchema.extend({ id: uuidSchema });
export const addEmployeeToDepartmentSchema = z.object({
  departmentId: uuidSchema,
  employeeId: uuidSchema,
  positionId: uuidSchema,
});

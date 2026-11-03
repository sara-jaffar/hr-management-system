import { z } from "zod";

const uuidSchema = z.string().uuid("Enter a valid identifier.");
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date in YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");
const positionTitleSchema = z
  .string()
  .trim()
  .min(2, "Enter a position title.")
  .max(100, "Position title is too long.");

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

// Placing a user who has no employee record yet. Either an existing position or a new title.
export const assignUserSchema = z
  .object({
    userId: z.string().trim().min(1, "A user is required."),
    departmentId: uuidSchema,
    positionId: uuidSchema.nullish(),
    newPositionTitle: positionTitleSchema.nullish(),
    startDate: dateSchema.nullish(),
    makeManager: z.boolean().default(false),
  })
  .superRefine((input, context) => {
    if (Boolean(input.positionId) === Boolean(input.newPositionTitle)) {
      context.addIssue({
        code: "custom",
        path: ["positionId"],
        message: "Choose a position or enter a new one.",
      });
    }
  });

export const employeeRefSchema = z.object({ employeeId: uuidSchema });
export const changeEmployeePositionSchema = z.object({ employeeId: uuidSchema, positionId: uuidSchema });
export const createPositionSchema = z.object({ departmentId: uuidSchema, title: positionTitleSchema });
export const updatePositionSchema = z.object({ id: uuidSchema, title: positionTitleSchema });
export const positionIdSchema = z.object({ id: uuidSchema });
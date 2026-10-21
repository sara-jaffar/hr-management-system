import { z } from "zod";

const uuidSchema = z.string().uuid("Enter a valid identifier.");
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date in YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");

const employeeFieldsSchema = z.object({
  userId: z.string().trim().min(1, "A user is required."),
  departmentId: uuidSchema,
  positionId: uuidSchema,
  managerId: uuidSchema.nullable().optional(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "TERMINATED"]),
  startDate: dateSchema,
  phone: z.string().trim().max(50, "Phone number is too long.").nullable().optional(),
});

export const createEmployeeSchema = employeeFieldsSchema.superRefine((input, context) => {
  if (input.managerId === input.userId) {
    context.addIssue({
      code: "custom",
      path: ["managerId"],
      message: "An employee cannot manage themselves.",
    });
  }
});

export const updateEmployeeSchema = employeeFieldsSchema
  .omit({ userId: true })
  .extend({
    id: uuidSchema,
  })
  .superRefine((input, context) => {
    if (input.managerId === input.id) {
      context.addIssue({
        code: "custom",
        path: ["managerId"],
        message: "An employee cannot manage themselves.",
      });
    }
  });

export const employeeIdSchema = z.object({
  id: uuidSchema,
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

import { z } from "zod";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date in YYYY-MM-DD format.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");

export const attendanceListSchema = z.object({
  date: dateSchema.optional(),
});

export const attendanceRecordIdSchema = z.object({
  recordId: z.string().cuid("Enter a valid attendance record identifier."),
});

export const attendanceCorrectionSchema = attendanceRecordIdSchema.extend({
  status: z.enum(["PRESENT", "LATE", "ABSENT"]),
  clockIn: z.coerce.date().nullable(),
  clockOut: z.coerce.date().nullable(),
  reason: z.string().trim().min(1, "A correction reason is required.").max(1000),
});

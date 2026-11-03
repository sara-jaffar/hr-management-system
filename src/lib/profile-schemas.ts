import { z } from "zod";
import { KIND_VALUES } from "@/lib/cv-schema";

const blankToNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .nullish()
    .transform((value) => (value ? value : null));

const list = (maxItems: number, maxLength: number) =>
  z
    .array(z.string().trim().min(1).max(maxLength))
    .max(maxItems)
    .transform((items) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });

const httpLink = z
  .string()
  .trim()
  .max(200)
  .refine((value) => /^https?:\/\/[^\s<>"']+$/i.test(value), "Links must start with http:// or https://");

export const experienceEntrySchema = z.object({
  title: blankToNull(120),
  company: blankToNull(120),
  kind: z.enum(KIND_VALUES),
  start: blankToNull(20),
  end: blankToNull(20),
  summary: blankToNull(300),
});

export const profileFieldsSchema = z.object({
  jobTitle: z.string().trim().min(2, "Enter your job title.").max(120),
  phone: blankToNull(40),
  location: blankToNull(120),
  summary: blankToNull(1000),
  links: z.array(httpLink).max(6),
  skills: list(60, 80),
  education: list(10, 200),
  languages: list(10, 200),
  certifications: list(10, 200),
  experience: z.array(experienceEntrySchema).max(20),
  totalExperienceYears: z.coerce.number().min(0).max(60),
});

export type ExperienceEntry = z.infer<typeof experienceEntrySchema>;

// What the form holds and the server returns. Loose on purpose: a draft may be incomplete.
export type ProfileValues = {
  jobTitle: string;
  phone: string;
  location: string;
  summary: string;
  links: string[];
  skills: string[];
  education: string[];
  languages: string[];
  certifications: string[];
  experience: ExperienceEntry[];
  totalExperienceYears: number;
};
import { z } from "zod";

export const CURRENT_EXTRACTION_VERSION = 3;
export const EVIDENCE_VALUES = ["experience", "project", "education", "listed"] as const;
export const LEVEL_VALUES = ["beginner", "intermediate", "advanced"] as const;
export const KIND_VALUES = ["job", "internship", "freelance", "other"] as const;

type Parsable<T> = {
  safeParse: (value: unknown) => { success: true; data: T } | { success: false };
};

// Keeps valid items and silently drops malformed ones, so one bad entry from the
// model never discards the whole list.
function lenientArray<T>(item: Parsable<T>, limit: number) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((entries) => {
      const kept: T[] = [];
      for (const entry of entries) {
        const parsed = item.safeParse(entry);
        if (parsed.success) kept.push(parsed.data);
        if (kept.length >= limit) break;
      }
      return kept;
    });
}

// .catch(null) also makes the key optional, so records saved before a field existed still parse.
const text = (max: number) =>
  z
    .unknown()
    .transform((value) => {
      if (typeof value !== "string") return null;
      const trimmed = value.trim().slice(0, max);
      return trimmed.length > 0 ? trimmed : null;
    })
    .catch(null);

const email = text(120)
  .transform((v) => (v && /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(v) ? v : null))
  .catch(null);

const phone = text(40)
  .transform((v) => {
    const cleaned = v ? v.replace(/[^\d+()\-.\s]/g, "").trim() : "";
    return cleaned.length >= 5 ? cleaned : null;
  })
  .catch(null);

export function formatPersonName(value: string): string {
  const normalized = value.trim().toLocaleLowerCase();
  return normalized.replace(/(^|[^\p{L}])(\p{L})/gu, (_match, separator: string, letter: string) => {
    return `${separator}${letter.toLocaleUpperCase()}`;
  });
}

// CV text is untrusted. Only http(s) links survive, so a "javascript:" link can never reach the UI.
const link = z
  .string()
  .transform((raw) => {
    const v = raw.trim().slice(0, 200);
    return !/^https?:\/\//i.test(v) && /^[\w.-]+\.[a-z]{2,}\//i.test(v) ? `https://${v}` : v;
  })
  .refine((v) => /^https?:\/\/[^\s<>"']+$/i.test(v));

const skillSchema = z.object({
  name: z.string().trim().min(1).max(80),
  evidence: z.enum(EVIDENCE_VALUES).catch("listed"),
  level: z.enum(LEVEL_VALUES).nullable().catch(null),
  years: z.number().min(0).max(60).nullable().catch(null),
});

const experienceSchema = z
  .object({
    title: text(120),
    company: text(120),
    kind: z.enum(KIND_VALUES).catch("other"),
    start: text(20),
    end: text(20),
    summary: text(300),
  })
  .refine((e) => e.title !== null || e.company !== null);

const shortText = z.string().trim().min(1).max(200);

const projectSchema = z
  .object({
    name: text(120),
    description: text(300),
    technologies: lenientArray(shortText, 15),
  })
  .refine((p) => p.name !== null);

export const extractedCvSchema = z.object({
  schemaVersion: z.number().catch(1),
  contact: z
    .object({
      name: text(120).transform((value) => (value ? formatPersonName(value) : null)),
      email,
      phone,
      location: text(120),
      links: lenientArray(link, 6),
    })
    .catch({ name: null, email: null, phone: null, location: null, links: [] }),
  headline: text(160),
  skills: lenientArray(skillSchema, 80),
  experience: lenientArray(experienceSchema, 20),
  projects: lenientArray(projectSchema, 15),
  totalExperienceYears: z.number().min(0).max(60).catch(0),
  education: lenientArray(shortText, 10),
  languages: lenientArray(shortText, 10),
  certifications: lenientArray(shortText, 10),
  summary: z
    .string()
    .catch("")
    .transform((v) => v.trim().slice(0, 600)),
  textQuality: z.enum(["good", "poor"]).catch("good"),
});

export type ExtractedCv = z.infer<typeof extractedCvSchema>;

const EMPTY_CV: ExtractedCv = {
  schemaVersion: 0,
  contact: { name: null, email: null, phone: null, location: null, links: [] },
  headline: null,
  skills: [],
  experience: [],
  projects: [],
  totalExperienceYears: 0,
  education: [],
  languages: [],
  certifications: [],
  summary: "",
  textQuality: "good",
};

export function parseExtractedCv(value: unknown): ExtractedCv {
  const result = extractedCvSchema.safeParse(value);
  return result.success ? result.data : EMPTY_CV;
}
import { z } from "zod";
import type { ExtractedCv } from "@/lib/cv-schema";
import { experienceEntrySchema, type ProfileValues } from "@/lib/profile-schemas";

export const EMPTY_PROFILE: ProfileValues = {
  jobTitle: "",
  phone: "",
  location: "",
  summary: "",
  links: [],
  skills: [],
  education: [],
  languages: [],
  certifications: [],
  experience: [],
  totalExperienceYears: 0,
};

// Turns a Gemini extraction into form values. Name and email are deliberately ignored:
// the invited account is the source of truth for those.
export function draftFromCv(cv: ExtractedCv): ProfileValues {
  return {
    jobTitle: cv.headline ?? cv.experience.find((entry) => entry.title)?.title ?? "",
    phone: cv.contact.phone ?? "",
    location: cv.contact.location ?? "",
    summary: cv.summary,
    links: cv.contact.links,
    skills: cv.skills.map((skill) => skill.name),
    education: cv.education,
    languages: cv.languages,
    certifications: cv.certifications,
    experience: cv.experience.map(({ title, company, kind, start, end, summary }) => ({
      title,
      company,
      kind,
      start,
      end,
      summary,
    })),
    totalExperienceYears: cv.totalExperienceYears,
  };
}

const strings = z.array(z.string()).catch([]);

export function readProfile(row: {
  jobTitle: string | null;
  phone: string | null;
  location: string | null;
  summary: string | null;
  links: unknown;
  skills: unknown;
  education: unknown;
  languages: unknown;
  certifications: unknown;
  experience: unknown;
  totalExperienceYears: number;
}): ProfileValues {
  return {
    jobTitle: row.jobTitle ?? "",
    phone: row.phone ?? "",
    location: row.location ?? "",
    summary: row.summary ?? "",
    links: strings.parse(row.links),
    skills: strings.parse(row.skills),
    education: strings.parse(row.education),
    languages: strings.parse(row.languages),
    certifications: strings.parse(row.certifications),
    experience: z.array(experienceEntrySchema).catch([]).parse(row.experience),
    totalExperienceYears: row.totalExperienceYears,
  };
}

const REQUIRED: { key: string; label: string; done: (v: ProfileValues) => boolean }[] = [
  { key: "jobTitle", label: "Job title", done: (v) => v.jobTitle.trim().length >= 2 },
  { key: "phone", label: "Phone number", done: (v) => v.phone.trim().length >= 5 },
  { key: "skills", label: "At least one skill", done: (v) => v.skills.length > 0 },
];

export function profileCompletion(values: ProfileValues) {
  const missing = REQUIRED.filter((field) => !field.done(values)).map((field) => field.label);
  return {
    complete: missing.length === 0,
    percent: Math.round(((REQUIRED.length - missing.length) / REQUIRED.length) * 100),
    missing,
  };
}
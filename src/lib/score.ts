const ALIASES: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  reactjs: "react",
  "react.js": "react",
  nodejs: "node.js",
  node: "node.js",
  postgres: "postgresql",
  nextjs: "next.js",
};

export function normalizeSkill(s: string): string {
  const k = s.trim().toLowerCase();
  return ALIASES[k] ?? k;
}

export function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function toCv(value: unknown): { skills: { name: string }[]; totalExperienceYears: number } {
  const v = (value ?? {}) as { skills?: unknown; totalExperienceYears?: unknown };
  const skills = Array.isArray(v.skills)
    ? v.skills.filter((s): s is { name: string } => typeof (s as { name?: unknown })?.name === "string")
    : [];
  return { skills, totalExperienceYears: Number(v.totalExperienceYears) || 0 };
}

export type MatchResult = {
  score: number;
  matched: string[];
  missing: string[];
  niceMatched: string[];
};

export function scoreMatch(
  cv: { skills: { name: string }[]; totalExperienceYears: number },
  job: { requiredSkills: string[]; niceToHave: string[]; minYears: number },
): MatchResult {
  const have = new Set(cv.skills.map((s) => normalizeSkill(s.name)));

  const matched = job.requiredSkills.filter((s) => have.has(normalizeSkill(s)));
  const missing = job.requiredSkills.filter((s) => !have.has(normalizeSkill(s)));
  const niceMatched = job.niceToHave.filter((s) => have.has(normalizeSkill(s)));

  const reqRatio = job.requiredSkills.length ? matched.length / job.requiredSkills.length : 1;
  const niceRatio = job.niceToHave.length ? niceMatched.length / job.niceToHave.length : 1;
  const expRatio = job.minYears <= 0 ? 1 : Math.min(cv.totalExperienceYears / job.minYears, 1);

  const score = Math.round((reqRatio * 0.6 + expRatio * 0.25 + niceRatio * 0.15) * 100);
  return { score, matched, missing, niceMatched };
}
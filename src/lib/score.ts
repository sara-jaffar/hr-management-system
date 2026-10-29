import type { ExtractedCv } from "@/lib/cv-schema";
import { IMPLIES, skillId } from "@/lib/skills";

export type Evidence = ExtractedCv["skills"][number]["evidence"];
export type Band = "strong" | "possible" | "weak";

export const BAND_LABEL: Record<Band, string> = { strong: "Strong", possible: "Possible", weak: "Weak" };

export function bandFor(score: number): Band {
  if (score >= 75) return "strong";
  if (score >= 50) return "possible";
  return "weak";
}

export type SkillResult = {
  skill: string;
  kind: "required" | "nice";
  status: "exact" | "related" | "missing";
  via: string | null;
  evidence: Evidence | null;
  credit: number;
};
export type Reason = { tone: "positive" | "neutral" | "negative"; text: string };
export type Component = {
  key: "required" | "experience" | "nice";
  label: string;
  weight: number;
  ratio: number;
  points: number;
};
export type Breakdown = {
  components: Component[];
  skills: SkillResult[];
  experienceYears: number;
  experienceEstimated: boolean;
  minYears: number;
  reasons: Reason[];
  lowConfidence: boolean;
};
export type MatchResult = {
  score: number;
  band: Band;
  matched: string[];
  missing: string[];
  niceMatched: string[];
  breakdown: Breakdown;
};
export type JobCriteria = { requiredSkills: string[]; niceToHave: string[]; minYears: number };

export function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

const EVIDENCE_FACTOR: Record<Evidence, number> = { experience: 1, project: 1, education: 0.9, listed: 0.85 };
const MONTH_MS = 30.4375 * 24 * 3600 * 1000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function parsePoint(value: string | null, now: Date, isEnd: boolean): number | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (["present", "current", "now", "ongoing", "today"].includes(v)) return now.getTime();
  const m = /^(\d{4})(?:-(\d{1,2}))?$/.exec(v);
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 1950 || year > now.getUTCFullYear() + 1) return null;
  if (!m[2]) return Date.UTC(isEnd ? year + 1 : year, 0, 1);
  const month = Number(m[2]) - 1;
  if (month < 0 || month > 11) return null;
  return Date.UTC(year, isEnd ? month + 1 : month, 1);
}

// Years of experience from dated entries. Overlapping roles are merged so they are not double counted.
export function computeExperience(cv: ExtractedCv, now = new Date()): { years: number; estimated: boolean } {
  const intervals: Array<[number, number]> = [];
  let unusable = false;

  for (const entry of cv.experience) {
    if (entry.kind === "other") continue;
    const start = parsePoint(entry.start, now, false);
    const rawEnd = parsePoint(entry.end, now, true);
    if (start === null || rawEnd === null || rawEnd <= start) {
      unusable = true;
      continue;
    }
    const end = Math.min(rawEnd, now.getTime());
    if (end > start) intervals.push([start, end]);
  }

  if (intervals.length === 0) return { years: round1(cv.totalExperienceYears), estimated: true };

  intervals.sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let [curStart, curEnd] = intervals[0];
  for (const [s, e] of intervals.slice(1)) {
    if (s <= curEnd) curEnd = Math.max(curEnd, e);
    else {
      totalMs += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  totalMs += curEnd - curStart;

  return { years: round1(totalMs / MONTH_MS / 12), estimated: unusable };
}

type PreparedSkill = { name: string; id: string; evidence: Evidence };

function matchSkill(skill: string, kind: "required" | "nice", have: PreparedSkill[]): SkillResult {
  const id = skillId(skill);
  let best: SkillResult = { skill, kind, status: "missing", via: null, evidence: null, credit: 0 };

  for (const cv of have) {
    let weight = 0;
    let status: "exact" | "related" = "exact";
    if (cv.id === id) {
      weight = 1;
    } else {
      const implied = IMPLIES[cv.id]?.find(([target]) => target === id);
      if (implied) {
        weight = implied[1];
        status = "related";
      }
    }
    if (weight === 0) continue;

    const credit = weight * EVIDENCE_FACTOR[cv.evidence];
    const better =
      best.status === "missing" ||
      (status === "exact" && best.status === "related") ||
      (status === best.status && credit > best.credit);
    if (better) {
      best = { skill, kind, status, via: status === "related" ? cv.name : null, evidence: cv.evidence, credit };
    }
  }
  return best;
}

export function scoreMatch(cv: ExtractedCv, job: JobCriteria, now = new Date()): MatchResult {
  const have: PreparedSkill[] = cv.skills.map((s) => ({ name: s.name, id: skillId(s.name), evidence: s.evidence }));
  const required = job.requiredSkills.map((s) => matchSkill(s, "required", have));
  const nice = job.niceToHave.map((s) => matchSkill(s, "nice", have));
  const experience = computeExperience(cv, now);
  const average = (list: SkillResult[]) => list.reduce((sum, s) => sum + s.credit, 0) / list.length;

  // Only the parts this job actually asks for are scored, then weights are rescaled to 100.
  const parts: Array<{ key: Component["key"]; label: string; base: number; ratio: number }> = [
    { key: "required", label: "Required skills", base: 60, ratio: required.length ? average(required) : 1 },
  ];
  if (job.minYears > 0) {
    parts.push({ key: "experience", label: "Experience", base: 25, ratio: Math.min(experience.years / job.minYears, 1) });
  }
  if (nice.length > 0) parts.push({ key: "nice", label: "Nice-to-have skills", base: 15, ratio: average(nice) });

  const baseTotal = parts.reduce((sum, p) => sum + p.base, 0);
  let assigned = 0;
  const components: Component[] = parts.map((p, index) => {
    const weight = index === parts.length - 1 ? 100 - assigned : Math.round((p.base / baseTotal) * 100);
    assigned += weight;
    return { key: p.key, label: p.label, weight, ratio: p.ratio, points: p.ratio * weight };
  });
  const score = Math.max(0, Math.min(100, Math.round(components.reduce((sum, c) => sum + c.points, 0))));

  const names = (list: SkillResult[]) => list.map((s) => s.skill).join(", ");
  const requiredHit = required.filter((s) => s.credit > 0);
  const requiredMissing = required.filter((s) => s.credit === 0);
  const niceHit = nice.filter((s) => s.credit > 0);
  const lowConfidence = cv.textQuality === "poor" || cv.skills.length === 0;

  const reasons: Reason[] = [];
  if (required.length > 0) {
    if (requiredHit.length === required.length) {
      reasons.push({ tone: "positive", text: `Covers all ${plural(required.length, "required skill")}: ${names(requiredHit)}.` });
    } else if (requiredHit.length > 0) {
      reasons.push({ tone: "neutral", text: `Covers ${requiredHit.length} of ${required.length} required skills: ${names(requiredHit)}.` });
      reasons.push({ tone: "negative", text: `Missing required skills: ${names(requiredMissing)}.` });
    } else {
      reasons.push({ tone: "negative", text: "None of the required skills were found in this CV." });
    }
  }
  for (const s of [...required, ...nice].filter((r) => r.status === "related")) {
    reasons.push({ tone: "neutral", text: `${s.skill} is covered indirectly by ${s.via} (counted at ${pct(s.credit)}).` });
  }
  const listedOnly = [...required, ...nice].filter((s) => s.status === "exact" && s.evidence === "listed");
  if (listedOnly.length > 0) {
    reasons.push({
      tone: "neutral",
      text: `${names(listedOnly)} ${listedOnly.length === 1 ? "appears" : "appear"} only in a skills list, with no work or project evidence (counted at 85%).`,
    });
  }
  if (job.minYears > 0) {
    const ratio = experience.years / job.minYears;
    reasons.push(
      ratio >= 1
        ? { tone: "positive", text: `${experience.years} years of experience meets the ${job.minYears}-year minimum.` }
        : {
            tone: ratio >= 0.5 ? "neutral" : "negative",
            text: `${experience.years} years of experience against a ${job.minYears}-year minimum (${pct(ratio)} of the requirement).`,
          },
    );
  } else {
    reasons.push({ tone: "neutral", text: `${experience.years} years of experience. This job sets no minimum, so experience is not scored.` });
  }
  if (nice.length > 0) {
    reasons.push({
      tone: niceHit.length > 0 ? "positive" : "neutral",
      text: niceHit.length > 0 ? `Has ${niceHit.length} of ${nice.length} nice-to-have skills: ${names(niceHit)}.` : "None of the nice-to-have skills were found.",
    });
  }
  if (experience.estimated) {
    reasons.push({ tone: "neutral", text: "Experience is estimated because some roles in the CV have no usable dates." });
  }
  if (lowConfidence) {
    reasons.push({ tone: "negative", text: "Little readable text was found. If this CV is a scan or image, the results are incomplete. Review the original." });
  }

  return {
    score,
    band: bandFor(score),
    matched: requiredHit.map((s) => s.skill),
    missing: requiredMissing.map((s) => s.skill),
    niceMatched: niceHit.map((s) => s.skill),
    breakdown: {
      components,
      skills: [...required, ...nice],
      experienceYears: experience.years,
      experienceEstimated: experience.estimated,
      minYears: job.minYears,
      reasons,
      lowConfidence,
    },
  };
}
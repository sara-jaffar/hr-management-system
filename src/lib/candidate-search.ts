import { CURRENT_EXTRACTION_VERSION, type ExtractedCv } from "@/lib/cv-schema";
import { KNOWN_SKILL_IDS, skillId } from "@/lib/skills";

export type SearchMatch = {
  id: string;
  jobId: string;
  jobTitle: string;
  stage: string;
};

export type SearchStage = "SUGGESTED" | "SHORTLISTED" | "INTERVIEWING" | "OFFERED" | "HIRED" | "REJECTED" | "WITHDRAWN";

export type SearchCandidate = {
  id: string;
  fileName: string;
  summary: string;
  embedding: number[] | null;
  profile: ExtractedCv;
  matches: SearchMatch[];
};

export type SearchFilters = {
  minYears: number;
  requiredSkills: string[];
  stage: SearchStage | null;
};

export type RankedCandidate = SearchCandidate & {
  similarity: number; // final relevance % shown in the UI (same value used for ranking)
  semantic: number; // calibrated semantic %, for the breakdown
  matchedSkills: string[];
  skillsTotal: number; // number of skills detected in the query
  score: number; // 0..1
  reason: string;
  staleEmbedding: boolean;
};

// Typical cosine for gemini-embedding-001 (query vs document): unrelated text sits
// near the floor, a strong match near the ceiling. Tune with real data.
export const SIM_FLOOR = 0.45;
export const SIM_CEIL = 0.85;
const SEMANTIC_WEIGHT = 0.7;
const SKILL_WEIGHT = 0.3;

const WORDS = /[\p{L}\p{N}+#.-]+/gu;

export function extractQuerySkills(query: string): string[] {
  const words = query.match(WORDS) ?? [];
  const found = new Set<string>();
  for (let size = 3; size >= 1; size--) {
    for (let index = 0; index <= words.length - size; index++) {
      const id = skillId(words.slice(index, index + size).join(" "));
      if (KNOWN_SKILL_IDS.has(id)) found.add(id);
    }
  }
  return [...found].sort();
}

function candidateSkillIds(profile: ExtractedCv): Set<string> {
  return new Set(profile.skills.map((skill) => skillId(skill.name)));
}

export function calibrateSimilarity(cos: number): number {
  const t = (cos - SIM_FLOOR) / (SIM_CEIL - SIM_FLOOR);
  return Math.max(0, Math.min(1, t));
}

export function rankCandidates(
  query: string,
  vector: number[],
  candidates: SearchCandidate[],
  filters: SearchFilters,
): RankedCandidate[] {
  const requiredIds = filters.requiredSkills.map(skillId);
  const querySkills = [...new Set([...extractQuerySkills(query), ...requiredIds])];

  return candidates
    .filter((c) => c.profile.totalExperienceYears >= filters.minYears)
    .filter((c) => {
      const have = candidateSkillIds(c.profile);
      return requiredIds.every((r) => have.has(r));
    })
    .filter((c) => !filters.stage || c.matches.some((m) => m.stage === filters.stage))
    .map((candidate) => {
      const have = candidateSkillIds(candidate.profile);
      const matchedSkills = querySkills.filter((s) => have.has(s));
      const semantic = candidate.embedding ? calibrateSimilarity(cosine(vector, candidate.embedding)) : 0;

      // Only blend in skills when the query names some, so a perfect
      // semantic match isn't capped below 100%.
      const score =
        querySkills.length === 0
          ? semantic
          : semantic * SEMANTIC_WEIGHT + (matchedSkills.length / querySkills.length) * SKILL_WEIGHT;

      const years = candidate.profile.totalExperienceYears;
      const reason =
        matchedSkills.length > 0
          ? `Matches ${matchedSkills.join(", ")}${years > 0 ? ` with ${years} years of experience` : ""}.`
          : "Semantic match based on the candidate's experience and profile.";

      return {
        ...candidate,
        similarity: Math.round(score * 100),
        semantic: Math.round(semantic * 100),
        matchedSkills,
        skillsTotal: querySkills.length,
        score,
        reason,
        staleEmbedding: candidate.profile.schemaVersion < CURRENT_EXTRACTION_VERSION,
      };
    })
    .sort((a, b) => b.score - a.score || a.fileName.localeCompare(b.fileName) || a.id.localeCompare(b.id));
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0; // different model/dimensions: not comparable
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
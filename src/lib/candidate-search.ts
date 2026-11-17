import { CURRENT_EXTRACTION_VERSION, type ExtractedCv } from "@/lib/cv-schema";
import { KNOWN_SKILL_IDS, skillId } from "@/lib/skills";

export type SearchMatch = {
  id: string;
  jobId: string;
  jobTitle: string;
  stage: string;
};

export type SearchStage = "SUGGESTED" | "SHORTLISTED" | "INTERVIEWING" | "OFFERED" | "HIRED";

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
  similarity: number;
  matchedSkills: string[];
  score: number;
  reason: string;
  staleEmbedding: boolean;
};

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

function normaliseSimilarity(value: number): number {
  return Math.max(0, Math.min(1, (value + 1) / 2));
}

export function rankCandidates(
  query: string,
  vector: number[],
  candidates: SearchCandidate[],
  filters: SearchFilters,
): RankedCandidate[] {
  const querySkills = [...new Set([...extractQuerySkills(query), ...filters.requiredSkills.map(skillId)])];
  return candidates
    .filter((candidate) => candidate.profile.totalExperienceYears >= filters.minYears)
    .filter((candidate) => filters.requiredSkills.map(skillId).every((required) => candidateSkillIds(candidate.profile).has(required)))
    .filter((candidate) => !filters.stage || candidate.matches.some((match) => match.stage === filters.stage))
    .flatMap((candidate) => {
      const skills = candidateSkillIds(candidate.profile);
      const matchedSkills = querySkills.filter((skill) => skills.has(skill));
      const similarity = normaliseSimilarity(candidate.embedding ? cosine(vector, candidate.embedding) : 0);
      const skillSignal = querySkills.length === 0 ? 0 : matchedSkills.length / querySkills.length;
      const score = similarity * 0.75 + skillSignal * 0.25;
      const reason =
        matchedSkills.length > 0
          ? `Matches ${matchedSkills.join(", ")}${candidate.profile.totalExperienceYears > 0 ? ` with ${candidate.profile.totalExperienceYears} years of experience` : ""}.`
          : "Semantic match based on the candidate's experience and profile.";
      return [{ ...candidate, similarity: Math.round(similarity * 100), matchedSkills, score, reason, staleEmbedding: candidate.profile.schemaVersion < CURRENT_EXTRACTION_VERSION }];
    })
    .sort((a, b) => b.score - a.score || a.fileName.localeCompare(b.fileName) || a.id.localeCompare(b.id));
}

export function cosine(a: number[], b: number[]): number {
  let sum = 0;
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index++) sum += a[index] * b[index];
  return sum;
}

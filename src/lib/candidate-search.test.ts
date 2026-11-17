import { describe, expect, it } from "vitest";
import type { ExtractedCv } from "@/lib/cv-schema";
import {
  calibrateSimilarity,
  rankCandidates,
  SIM_CEIL,
  SIM_FLOOR,
  type SearchCandidate,
} from "@/lib/candidate-search";

const FILTERS = { minYears: 0, requiredSkills: [], stage: null } as const;

function candidate(id: string, embedding: number[] | null): SearchCandidate {
  return {
    id,
    fileName: `${id}.pdf`,
    summary: "",
    embedding,
    matches: [],
    profile: { skills: [], totalExperienceYears: 1, schemaVersion: 999 } as unknown as ExtractedCv,
  };
}

describe("calibrateSimilarity", () => {
  it("maps floor to 0 and ceiling to 1", () => {
    expect(calibrateSimilarity(SIM_FLOOR)).toBe(0);
    expect(calibrateSimilarity(SIM_CEIL)).toBe(1);
  });
  it("clamps out-of-range values", () => {
    expect(calibrateSimilarity(-1)).toBe(0);
    expect(calibrateSimilarity(1)).toBe(1);
  });
});

describe("rankCandidates", () => {
  const vector = [1, 0];

  it("scores a candidate with no embedding at 0 semantic", () => {
    const [hit] = rankCandidates("zzzz", vector, [candidate("a", null)], FILTERS);
    expect(hit.semantic).toBe(0);
    expect(hit.similarity).toBe(0);
  });

  it("lets a query with no skills reach 100%", () => {
    const [hit] = rankCandidates("zzzz", vector, [candidate("a", [1, 0])], FILTERS);
    expect(hit.similarity).toBe(100);
  });

  it("shows non-increasing percentages down the list", () => {
    const hits = rankCandidates(
      "zzzz",
      vector,
      [candidate("a", [0.6, 0.8]), candidate("b", [1, 0]), candidate("c", [0, 1])],
      FILTERS,
    );
    const values = hits.map((h) => h.similarity);
    expect(values).toEqual([...values].sort((x, y) => y - x));
  });
});
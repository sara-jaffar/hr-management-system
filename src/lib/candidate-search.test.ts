import { describe, expect, it } from "vitest";
import { parseExtractedCv } from "@/lib/cv-schema";
import { extractQuerySkills, rankCandidates, type SearchCandidate } from "@/lib/candidate-search";

const profile = (skills: string[], years = 3, schemaVersion = 3) =>
  parseExtractedCv({
    schemaVersion,
    contact: { name: "Test Candidate" },
    skills: skills.map((name) => ({ name, evidence: "listed" })),
    totalExperienceYears: years,
  });

const candidate = (id: string, skills: string[], embedding: number[], years = 3): SearchCandidate => ({
  id,
  fileName: `${id}.pdf`,
  summary: "",
  embedding,
  profile: profile(skills, years),
  matches: [{ id: `${id}-match`, jobId: "job-1", jobTitle: "Engineer", stage: "SHORTLISTED" }],
});

describe("candidate search ranking", () => {
  it("extracts canonical skills from aliases and phrases", () => {
    expect(extractQuerySkills("React and PostgreSQL with machine learning")).toEqual(["machinelearning", "postgresql", "react"]);
  });

  it("filters required skills and ranks skill matches ahead of semantic-only matches", () => {
    const hits = rankCandidates(
      "React developer",
      [1, 0],
      [candidate("semantic", ["Vue"], [0.99, 0]), candidate("skill", ["React"], [0.8, 0])],
      { minYears: 0, requiredSkills: [], stage: null },
    );
    expect(hits.map((hit) => hit.id)).toEqual(["skill", "semantic"]);
    expect(hits[0]?.matchedSkills).toEqual(["react"]);
  });

  it("applies experience and stage filters", () => {
    const hits = rankCandidates(
      "engineer",
      [1, 0],
      [candidate("junior", ["React"], [1, 0], 1), candidate("shortlisted", ["React"], [1, 0], 5)],
      { minYears: 3, requiredSkills: ["React"], stage: "SHORTLISTED" },
    );
    expect(hits.map((hit) => hit.id)).toEqual(["shortlisted"]);
  });
});

import { describe, expect, it } from "vitest";
import { skillId } from "@/lib/skills";

const groups: string[][] = [
  ["Node", "Node.js", "nodejs", "NodeJS"],
  ["CSS", "CSS3"],
  ["AWS", "Amazon Web Services"],
  ["REST API", "REST APIs", "RESTful", "RESTful API"],
  ["Next", "Next.js", "NextJS"],
  ["Express", "Express.js"],
  ["JS", "JavaScript", "ES6"],
  ["Postgres", "PostgreSQL"],
  ["K8s", "Kubernetes"],
];

describe("skillId", () => {
  for (const group of groups) {
    it(`maps ${group.join(" / ")} to one id`, () => {
      expect(new Set(group.map(skillId)).size).toBe(1);
    });
  }
  it("keeps different skills apart", () => {
    expect(skillId("Java")).not.toBe(skillId("JavaScript"));
  });
});
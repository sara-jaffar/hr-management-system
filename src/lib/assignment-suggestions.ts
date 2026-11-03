export type DepartmentChoice = {
  id: string;
  name: string;
  hasManager: boolean;
  positions: { id: string; title: string }[];
};

export type Suggestion = {
  departmentId: string;
  positionId: string | null;
  reason: string;
};

const NOISE = new Set([
  "senior", "junior", "lead", "head", "chief", "principal", "associate", "assistant", "intern",
  "the", "and", "of", "for",
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#.]+/u)
    .map((token) => (token.length > 3 && token.endsWith("s") ? token.slice(0, -1) : token))
    .filter((token) => token.length > 1 && !NOISE.has(token));
}

// "designer" ~ "design", "developer" ~ "development"
function same(a: string, b: string): boolean {
  return a === b || (a.length >= 6 && b.length >= 6 && a.slice(0, 5) === b.slice(0, 5));
}

function overlap(a: string[], b: string[]): number {
  return a.filter((token) => b.some((other) => same(token, other))).length;
}

const normalize = (text: string) => tokens(text).join(" ");

// Plain code, no AI call. Scores every department and position against the job title.
export function suggestPlacement(
  jobTitle: string,
  skills: string[],
  departments: DepartmentChoice[],
): Suggestion | null {
  const title = tokens(jobTitle);
  if (title.length === 0 && skills.length === 0) return null;
  const skillTokens = skills.flatMap(tokens);

  let best: (Suggestion & { score: number }) | null = null;
  const consider = (candidate: Suggestion & { score: number }) => {
    if (candidate.score > 0 && (!best || candidate.score > best.score)) best = candidate;
  };

  for (const department of departments) {
    const departmentTokens = tokens(department.name);
    const departmentScore = overlap(title, departmentTokens) * 4 + overlap(skillTokens, departmentTokens);

    consider({
      departmentId: department.id,
      positionId: null,
      score: departmentScore,
      reason: "The department name matches their job title.",
    });

    for (const position of department.positions) {
      const positionTokens = tokens(position.title);
      const exact = title.length > 0 && normalize(position.title) === normalize(jobTitle) ? 100 : 0;
      consider({
        departmentId: department.id,
        positionId: position.id,
        score: exact + overlap(title, positionTokens) * 10 + overlap(skillTokens, positionTokens) + departmentScore,
        reason: exact ? "Same title as their profile." : "Close to the job title on their profile.",
      });
    }
  }

  if (!best) return null;
  const { departmentId, positionId, reason } = best;
  return { departmentId, positionId, reason };
}
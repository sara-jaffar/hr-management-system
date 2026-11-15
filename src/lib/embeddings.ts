import "server-only";
import type { ExtractedCv } from "@/lib/cv-schema";
import { geminiClient } from "@/lib/gemini";

const MODEL = "gemini-embedding-001";
const DIMENSIONS = 768;

// The text that represents a candidate in semantic search.
export function candidateText(cv: ExtractedCv): string {
  return [
    cv.headline,
    cv.summary,
    `Skills: ${cv.skills.map((s) => s.name).join(", ")}`,
    ...cv.experience.map((e) => `${e.title ?? ""} at ${e.company ?? ""}: ${e.summary ?? ""}`),
    ...cv.projects.map((p) => `Project ${p.name}: ${p.description ?? ""} (${p.technologies.join(", ")})`),
    ...cv.education,
  ]
    .filter((line): line is string => Boolean(line && line.trim()))
    .join("\n")
    .slice(0, 6000);
}

export async function embedText(text: string): Promise<number[] | null> {
  const { ai } = geminiClient();
  const res = await ai.models.embedContent({
    model: MODEL,
    contents: text,
    config: { outputDimensionality: DIMENSIONS },
  });
  const values = res.embeddings?.[0]?.values;
  if (!values || values.length === 0) return null;
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0)) || 1;
  return values.map((v) => v / norm); // normalized, so a dot product equals cosine similarity
}

export function cosine(a: number[], b: number[]): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) sum += a[i] * b[i];
  return sum;
}
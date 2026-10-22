import { z } from "zod";

const relativePathSchema = z.string().refine(
  (value) => {
    if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
      return false;
    }

    try {
      return new URL(value, "https://peoplewise.invalid").origin === "https://peoplewise.invalid";
    } catch {
      return false;
    }
  },
  "The redirect path must be a relative path on this site.",
);

export function safeRelativePath(value: unknown): string | null {
  const parsed = relativePathSchema.safeParse(value);
  return parsed.success && parsed.data !== "/login" ? parsed.data : null;
}

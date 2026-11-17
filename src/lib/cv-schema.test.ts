import { describe, expect, it } from "vitest";
import { formatPersonName, parseExtractedCv } from "@/lib/cv-schema";

describe("formatPersonName", () => {
  it("normalizes names from CVs without losing name separators", () => {
    expect(formatPersonName("  ADA LOVELACE  ")).toBe("Ada Lovelace");
    expect(formatPersonName("mary-jane o'connor")).toBe("Mary-Jane O'Connor");
  });

  it("normalizes extracted contact names", () => {
    expect(parseExtractedCv({ contact: { name: "GRACE HOPPER" } }).contact.name).toBe("Grace Hopper");
  });
});

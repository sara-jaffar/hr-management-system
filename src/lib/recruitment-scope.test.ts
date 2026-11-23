import { describe, expect, it } from "vitest";
import { feedbackDueFor, notHired, visibleMatch } from "@/lib/recruitment-scope";

describe("feedbackDueFor", () => {
  const now = new Date("2026-01-01T10:00:00.000Z");

  it("only matches interviews assigned to the given user", () => {
    expect(feedbackDueFor("manager-1", now)).toEqual({
      interviewerId: "manager-1",
      status: "SCHEDULED",
      scheduledAt: { lt: now },
    });
  });

  it("never gives two people the same scope", () => {
    expect(feedbackDueFor("manager-1", now)).not.toEqual(feedbackDueFor("hr-1", now));
  });
});

describe("hired candidates", () => {
  it("excludes candidates that have a hired application", () => {
    expect(notHired).toEqual({ matches: { none: { stage: "HIRED" } } });
  });

  it("keeps the hired application on its own job and hides the person elsewhere", () => {
    expect(visibleMatch).toEqual({ OR: [{ stage: "HIRED" }, { candidate: notHired }] });
  });
});
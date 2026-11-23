import { describe, expect, it } from "vitest";
import { feedbackDueFor, isFormerHire, notHired, visibleMatch, type HireState } from "@/lib/recruitment-scope";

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

describe("isFormerHire", () => {
  const hired = (hiredUser: HireState["hiredUser"]): HireState => ({ stage: "HIRED", hiredUser });

  it("is false for applications that were not hired", () => {
    expect(isFormerHire({ stage: "OFFERED", hiredUser: null })).toBe(false);
  });

  it("is false for an active employee", () => {
    expect(isFormerHire(hired({ status: "ACTIVE", employeeProfile: { deletedAt: null, status: "ACTIVE" } }))).toBe(false);
  });

  it("is false for someone who has not set a password yet", () => {
    expect(isFormerHire(hired({ status: "INVITED", employeeProfile: null }))).toBe(false);
  });

  it("is true when the account is disabled, even without an employee record", () => {
    expect(isFormerHire(hired({ status: "DISABLED", employeeProfile: null }))).toBe(true);
  });

  it("is true when the employee is terminated or deleted", () => {
    expect(isFormerHire(hired({ status: "ACTIVE", employeeProfile: { deletedAt: new Date(), status: "TERMINATED" } }))).toBe(true);
    expect(isFormerHire(hired({ status: "ACTIVE", employeeProfile: { deletedAt: null, status: "TERMINATED" } }))).toBe(true);
  });

  it("is true when the account no longer exists", () => {
    expect(isFormerHire(hired(null))).toBe(true);
  });
});
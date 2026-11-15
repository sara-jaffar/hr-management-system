import { describe, expect, it } from "vitest";
import {
  canDeactivate,
  canReactivate,
  isAwaitingAssignment,
  isVisibleInPeopleList,
  unassignEmployeeState,
} from "@/lib/org-rules";

describe("organization rules", () => {
  it("rejects self-deactivation", () => {
    expect(canDeactivate(
      { actorId: "same", userId: "same", role: "HR_ADMIN" },
      { hrAdmins: 2, superAdmins: 1 },
    ).allowed).toBe(false);
  });

  it("protects the last HR administrator and super administrator", () => {
    expect(canDeactivate(
      { actorId: "actor", userId: "hr", role: "HR_ADMIN" },
      { hrAdmins: 1, superAdmins: 1 },
    )).toEqual({ allowed: false, reason: expect.stringContaining("last HR") });
    expect(canDeactivate(
      { actorId: "actor", userId: "super", role: "SUPER_ADMIN" },
      { hrAdmins: 2, superAdmins: 1 },
    )).toEqual({ allowed: false, reason: expect.stringContaining("last super") });
  });

  it("keeps the user status unchanged while unassigning", () => {
    expect(unassignEmployeeState({ userStatus: "ACTIVE", employeeStatus: "ACTIVE" }))
      .toEqual({ userStatus: "ACTIVE", employeeStatus: "UNASSIGNED" });
    expect(unassignEmployeeState({ userStatus: "INVITED", employeeStatus: "ACTIVE" }).userStatus).toBe("INVITED");
  });

  it("recognizes invited and active unassigned people", () => {
    expect(isAwaitingAssignment({
      userStatus: "INVITED",
      role: "EMPLOYEE",
      employee: { deletedAt: null, status: "UNASSIGNED" },
    })).toBe(true);
    expect(isAwaitingAssignment({
      userStatus: "ACTIVE",
      role: "HR_ADMIN",
      employee: { deletedAt: null, status: "UNASSIGNED" },
    })).toBe(true);
    expect(isAwaitingAssignment({
      userStatus: "INVITED",
      role: "EMPLOYEE",
      employee: { deletedAt: null, status: "ACTIVE" },
    })).toBe(false);
    expect(isVisibleInPeopleList({ employeeDeletedAt: null, employeeStatus: "ACTIVE" })).toBe(true);
  });

  it("requires a terminated, soft-deleted employee for reactivation", () => {
    expect(canReactivate({ deletedAt: new Date(), status: "TERMINATED" })).toBe(true);
    expect(canReactivate({ deletedAt: null, status: "TERMINATED" })).toBe(false);
    expect(canReactivate({ deletedAt: new Date(), status: "UNASSIGNED" })).toBe(false);
  });
});

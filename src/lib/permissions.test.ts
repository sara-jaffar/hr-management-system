import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/permissions";
import { canActOnTarget, canCreateEmployeeForRole } from "@/lib/org-rules";

describe("role permissions and account rules", () => {
  it("allows audit access only for super administrators", () => {
    expect(hasPermission("SUPER_ADMIN", "audit:view")).toBe(true);
    expect(hasPermission("HR_ADMIN", "audit:view")).toBe(false);
  });

  it("prevents HR administrators from acting on super administrators", () => {
    expect(canActOnTarget("HR_ADMIN", "SUPER_ADMIN")).toBe(false);
    expect(canActOnTarget("SUPER_ADMIN", "SUPER_ADMIN")).toBe(true);
  });

  it("keeps super administrators out of Employee records", () => {
    expect(canCreateEmployeeForRole("SUPER_ADMIN")).toBe(false);
    expect(canCreateEmployeeForRole("HR_ADMIN")).toBe(true);
  });
});

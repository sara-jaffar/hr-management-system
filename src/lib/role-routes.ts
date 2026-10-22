import type { UserRole } from "@/lib/permissions";

export const roleLandingPath: Record<UserRole, string> = {
  SUPER_ADMIN: "/admin",
  HR_ADMIN: "/admin",
  MANAGER: "/manager",
  EMPLOYEE: "/employee",
};

export function landingPathForRole(role: UserRole): string {
  return roleLandingPath[role];
}

import type { UserRole } from "@/lib/permissions";

export const roleLandingPath: Record<UserRole, string> = {
  SUPER_ADMIN: "/admin/people",
  HR_ADMIN: "/admin/people",
  MANAGER: "/manager",
  EMPLOYEE: "/employee",
};

export function landingPathForRole(role: UserRole): string {
  return roleLandingPath[role];
}

export const dashboardRoles: Record<string, readonly UserRole[]> = {
  "/admin": ["SUPER_ADMIN", "HR_ADMIN"],
  "/manager": ["MANAGER"],
  "/employee": ["EMPLOYEE"],
};

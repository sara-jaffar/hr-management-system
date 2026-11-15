export const USER_ROLES = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export function isUserRole(value: string): value is UserRole {
  return USER_ROLES.some((role) => role === value);
}

export const PERMISSIONS = [
  "dashboard:view",
  "workspace:view",
  "account:password-change",
  "employee:view-all",
  "employee:view-own",
  "employee:view-direct-reports",
  "employee:create",
  "employee:update",
  "employee:deactivate",
  "attendance:view-all",
  "attendance:view-own",
  "attendance:view-direct-reports",
  "attendance:clock-own",
  "attendance:manage",
  "leave:view",
  "leave:create",
  "leave:approve",
  "leave:request",
  "leave:view-own",
  "leave:view-team",
  "leave:view-all",
  "leave:approve-manager",
  "leave:approve-hr",
  "recruitment:view",
  "recruitment:manage",
  "admin:invite",
  "admin:reset-password",
  "profile:edit-own",
  "profile:view-all",
  "recruitment:view",
  "recruitment:manage",
  "recruitment:request",
  "recruitment:interview",
  "recruitment:review",
  "audit:view",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const permissionsByRole: Record<UserRole, readonly Permission[]> = {
  SUPER_ADMIN: [
    "workspace:view",
    "leave:request",
    "leave:view-own",
    "leave:view-all",
    "leave:approve-hr",
    "account:password-change",
    "employee:view-all",
    "employee:create",
    "employee:update",
    "employee:deactivate",
    "admin:invite",
    "audit:view",
    "admin:reset-password",
    "profile:edit-own",
    "profile:view-all",
  ],
  HR_ADMIN: [
    "dashboard:view",
    "workspace:view",
    "account:password-change",
    "employee:view-all",
    "employee:view-own",
    "employee:view-direct-reports",
    "employee:create",
    "employee:update",
    "employee:deactivate",
    "attendance:view-all",
    "attendance:view-own",
    "attendance:view-direct-reports",
    "attendance:clock-own",
    "attendance:manage",
    "leave:view",
    "leave:request",
    "leave:view-own",
    "leave:view-all",
    "leave:approve-hr",
    "recruitment:view",
    "recruitment:manage",
    "recruitment:interview",
    "recruitment:review",
    "admin:invite",
    "audit:view",
    "admin:reset-password",
    "profile:edit-own",
    "profile:view-all",
  ],
  MANAGER: [
    "dashboard:view",
    "workspace:view",
    "account:password-change",
    "employee:view-all",
    "employee:view-own",
    "employee:view-direct-reports",
    "attendance:view-all",
    "attendance:view-own",
    "attendance:view-direct-reports",
    "attendance:clock-own",
    "attendance:manage",
    "leave:view",
    "leave:request",
    "leave:view-own",
    "leave:view-team",
    "leave:approve-manager",
    "recruitment:request",
    "recruitment:interview",
    "recruitment:review",
    "profile:edit-own",
  ],
  EMPLOYEE: [
    "workspace:view",
    "account:password-change",
    "attendance:view-own",
    "attendance:clock-own",
    "leave:view",
    "leave:request",
    "leave:view-own",
    "profile:edit-own",
  ],
};

type RoutePermission = {
  prefix: string;
  permission: Permission;
};

export const routePermissions: readonly RoutePermission[] = [
  { prefix: "/admin/invite", permission: "admin:invite" },
  { prefix: "/admin/reset-password", permission: "admin:reset-password" },
  { prefix: "/employees", permission: "employee:view-all" },
  { prefix: "/attendance", permission: "attendance:view-own" },
  { prefix: "/account", permission: "account:password-change" },
  { prefix: "/profile", permission: "profile:edit-own" },
  { prefix: "/leave", permission: "leave:view-own" },
  { prefix: "/recruitment/review", permission: "recruitment:review" },
  { prefix: "/recruitment/interviews", permission: "recruitment:interview" },
  { prefix: "/recruitment/requests", permission: "recruitment:request" },
  { prefix: "/recruitment", permission: "recruitment:view" },
  { prefix: "/dashboard", permission: "dashboard:view" },
  { prefix: "/admin/audit", permission: "audit:view" },
  { prefix: "/admin/deactivated", permission: "employee:deactivate" },
  { prefix: "/admin", permission: "employee:view-all" },
  { prefix: "/manager", permission: "employee:view-direct-reports" },
  { prefix: "/employee", permission: "employee:view-own" },
  { prefix: "/", permission: "dashboard:view" },
];

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return permissionsByRole[role].includes(permission);
}

export function permissionForPath(pathname: string): Permission | null {
  return (
    routePermissions.find(
      ({ prefix }) => pathname === prefix || (prefix !== "/" && pathname.startsWith(`${prefix}/`)),
    )?.permission ?? null
  );
}
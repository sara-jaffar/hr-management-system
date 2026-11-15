import type { UserRole } from "@/lib/permissions";

export type DeactivationTarget = {
  actorId: string;
  userId: string;
  role: UserRole;
};

export type ActiveRoleCounts = {
  hrAdmins: number;
  superAdmins: number;
};

export type RuleResult = { allowed: true } | { allowed: false; reason: string };

export function canActOnTarget(actorRole: UserRole, targetRole: UserRole): boolean {
  return actorRole !== "HR_ADMIN" || targetRole !== "SUPER_ADMIN";
}

export function canCreateEmployeeForRole(role: UserRole): boolean {
  return role !== "SUPER_ADMIN";
}

export function canDeactivate(target: DeactivationTarget, counts: ActiveRoleCounts): RuleResult {
  if (target.actorId === target.userId) {
    return { allowed: false, reason: "You cannot deactivate your own account." };
  }
  if (target.role === "HR_ADMIN" && counts.hrAdmins <= 1) {
    return { allowed: false, reason: "You cannot deactivate the last HR administrator. Invite another one first." };
  }
  if (target.role === "SUPER_ADMIN" && counts.superAdmins <= 1) {
    return { allowed: false, reason: "You cannot deactivate the last super admin." };
  }
  return { allowed: true };
}

export function canReactivate(target: { deletedAt: Date | null; status: string }): boolean {
  return target.deletedAt !== null && target.status === "TERMINATED";
}

export function isAwaitingAssignment(input: {
  userStatus: "INVITED" | "ACTIVE" | "DISABLED";
  role: UserRole;
  employee: { deletedAt: Date | null; status: "ACTIVE" | "ON_LEAVE" | "TERMINATED" | "UNASSIGNED" } | null;
}): boolean {
  if (!["EMPLOYEE", "MANAGER", "HR_ADMIN"].includes(input.role) || !["INVITED", "ACTIVE"].includes(input.userStatus)) {
    return false;
  }
  return input.employee === null || input.employee.deletedAt !== null || input.employee.status === "UNASSIGNED";
}

export function isVisibleInPeopleList(input: {
  employeeDeletedAt: Date | null;
  employeeStatus: "ACTIVE" | "ON_LEAVE" | "TERMINATED" | "UNASSIGNED";
}): boolean {
  return input.employeeDeletedAt === null && ["ACTIVE", "ON_LEAVE", "UNASSIGNED"].includes(input.employeeStatus);
}

export function unassignEmployeeState(input: {
  userStatus: "INVITED" | "ACTIVE" | "DISABLED";
  employeeStatus: "ACTIVE" | "ON_LEAVE" | "UNASSIGNED" | "TERMINATED";
}) {
  return {
    userStatus: input.userStatus,
    employeeStatus: "UNASSIGNED" as const,
  };
}

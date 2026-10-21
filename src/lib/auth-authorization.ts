import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { recordDeniedAccess } from "@/lib/access-audit";
import {
  hasPermission,
  permissionsByRole,
  type Permission,
  type UserRole,
} from "@/lib/permissions";

export type { UserRole } from "@/lib/permissions";

const roleSchema = z.enum(["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"]);
const statusSchema = z.enum(["INVITED", "ACTIVE", "DISABLED"]);

export class AuthorizationError extends Error {
  readonly code = "FORBIDDEN";

  constructor(message = "You are not authorized to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function requireSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const role = roleSchema.safeParse(session.user.role);
  const status = statusSchema.safeParse(session.user.status);

  if (!role.success || !status.success || status.data !== "ACTIVE") {
    redirect("/login");
  }

  return {
    ...session,
    user: {
      ...session.user,
      role: role.data,
      status: status.data,
    },
  };
}

async function deny(
  session: Awaited<ReturnType<typeof requireSession>>,
  permission: string,
): Promise<never> {
  await recordDeniedAccess(await headers(), {
    actorId: session.user.id,
    permission,
  });
  throw new AuthorizationError();
}

export async function requireRole(allowedRoles: readonly UserRole[]) {
  const session = await requireSession();

  if (!allowedRoles.includes(session.user.role)) {
    return deny(session, `role:${allowedRoles.join(",")}`);
  }

  return session;
}

export async function requirePermission(permission: Permission) {
  const session = await requireSession();

  if (!hasPermission(session.user.role, permission)) {
    return deny(session, permission);
  }

  return session;
}

export function permissionsForRole(role: UserRole): readonly Permission[] {
  return permissionsByRole[role];
}

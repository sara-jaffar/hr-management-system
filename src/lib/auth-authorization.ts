import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";

const roleSchema = z.enum(["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"]);
const statusSchema = z.enum(["INVITED", "ACTIVE", "DISABLED"]);

export type UserRole = z.infer<typeof roleSchema>;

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

export async function requireRole(allowedRoles: readonly UserRole[]) {
  const session = await requireSession();

  if (!allowedRoles.includes(session.user.role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return session;
}

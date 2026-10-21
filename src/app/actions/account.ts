"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { AuditAction } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

const allRoles = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"] as const;
const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
    confirmation: z.string(),
  })
  .refine((input) => input.newPassword === input.confirmation, {
    message: "Passwords do not match.",
    path: ["confirmation"],
  });

const GENERIC_PASSWORD_ERROR = "Unable to change your password.";

function requestMetadata(requestHeaders: Headers) {
  return {
    ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: requestHeaders.get("user-agent"),
  };
}

export async function changePassword(input: unknown) {
  const session = await requireRole(allRoles);
  const parsed = passwordChangeSchema.safeParse(input);
  const requestHeaders = await headers();
  const metadata = requestMetadata(requestHeaders);

  if (!parsed.success) {
    return { success: false as const, message: GENERIC_PASSWORD_ERROR };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: requestHeaders,
    });

    await prisma.auditLog.create({
      data: {
        action: AuditAction.PASSWORD_CHANGED,
        success: true,
        subjectId: session.user.id,
        ...metadata,
        metadata: { method: "authenticated_change" },
      },
    });

    return { success: true as const };
  } catch {
    await prisma.auditLog.create({
      data: {
        action: AuditAction.PASSWORD_CHANGED,
        success: false,
        subjectId: session.user.id,
        ...metadata,
        metadata: { method: "authenticated_change", reason: "verification_failed" },
      },
    });

    return { success: false as const, message: GENERIC_PASSWORD_ERROR };
  }
}

export async function logout() {
  await requireRole(allRoles);
  const requestHeaders = await headers();

  try {
    await auth.api.signOut({ headers: requestHeaders });
  } catch {
    throw new Error("Unable to sign out.");
  }

  return { success: true as const };
}

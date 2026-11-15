"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { AuditAction, UserStatus } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { hasPermission, isUserRole, permissionForPath } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { landingPathForRole } from "@/lib/role-routes";
import { safeRelativePath } from "@/lib/safe-redirect";

const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
  callbackUrl: z.unknown().optional(),
});

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const GENERIC_LOGIN_ERROR = "Unable to sign in with those credentials.";
const ONBOARDING_PATH = "/profile?welcome=1";

type LoginResult =
  | { success: true; redirectPath: string }
  | { success: false; message: string };

function requestMetadata(requestHeaders: Headers) {
  return {
    ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: requestHeaders.get("user-agent"),
  };
}

export async function signIn(input: unknown): Promise<LoginResult> {
  // TODO: Add distributed IP/email rate limiting before authentication.
  const parsed = loginSchema.safeParse(input);
  const requestHeaders = await headers();
  const metadata = requestMetadata(requestHeaders);

  if (!parsed.success) {
    return { success: false, message: GENERIC_LOGIN_ERROR };
  }

  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
      status: true,
      lockedUntil: true,
      failedLoginAttempts: true,
      profile: { select: { completedAt: true } },
    },
  });

  const now = new Date();
  const isLocked = user?.lockedUntil !== null && user?.lockedUntil !== undefined && user.lockedUntil > now;
  const isActive = user?.status === UserStatus.ACTIVE;

  if (isLocked || !isActive) {
    if (user) {
      await prisma.auditLog.create({
        data: {
          action: AuditAction.LOGIN_FAILURE,
          success: false,
          subjectId: user.id,
          ...metadata,
          metadata: { reason: isLocked ? "locked" : "inactive" },
        },
      });
    }

    return { success: false, message: GENERIC_LOGIN_ERROR };
  }

  if (!user || !isUserRole(user.role)) {
    return { success: false, message: GENERIC_LOGIN_ERROR };
  }

  const callbackUrl = safeRelativePath(parsed.data.callbackUrl);
  const callbackPermission = callbackUrl ? permissionForPath(new URL(callbackUrl, "http://localhost").pathname) : null;
  const safeCallbackUrl =
    callbackUrl && (!callbackPermission || hasPermission(user.role, callbackPermission))
      ? callbackUrl
      : null;
  // Onboarding comes first: until the profile is complete, every sign-in lands on /profile.
  const redirectPath =
    user.role === "SUPER_ADMIN" || user.profile?.completedAt
      ? (safeCallbackUrl ?? landingPathForRole(user.role))
      : ONBOARDING_PATH;

  try {
    await auth.api.signInEmail({
      body: {
        email,
        password: parsed.data.password,
      },
      headers: requestHeaders,
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    await prisma.auditLog.create({
      data: {
        action: AuditAction.LOGIN_SUCCESS,
        success: true,
        subjectId: user.id,
        ...metadata,
      },
    });

    return { success: true, redirectPath };
  } catch {
    const failedLoginAttempts = user.failedLoginAttempts + 1;
    const lockedUntil =
      failedLoginAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MS)
        : null;

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts, lockedUntil },
    });
    await prisma.auditLog.create({
      data: {
        action: AuditAction.LOGIN_FAILURE,
        success: false,
        subjectId: user.id,
        ...metadata,
        metadata: {
          reason: "invalid_credentials",
          failedLoginAttempts,
          locked: lockedUntil !== null,
        },
      },
    });

    return { success: false, message: GENERIC_LOGIN_ERROR };
  }
}
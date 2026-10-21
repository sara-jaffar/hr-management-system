"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { AuditAction, Role, TokenPurpose } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";
import { resetUserPassword } from "@/lib/password-setup";

const resetRequestSchema = z.object({
  email: z.string().trim().email().max(320),
});

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getBaseUrl(): string {
  const baseUrl = process.env.BETTER_AUTH_URL;

  if (!baseUrl) {
    throw new Error("BETTER_AUTH_URL must be configured before creating reset links.");
  }

  return baseUrl.replace(/\/$/, "");
}

export async function createPasswordReset(input: unknown) {
  const actor = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const parsed = resetRequestSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error("Unable to create this password reset.");
  }

  const email = parsed.data.email.toLowerCase();
  const target = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true },
  });

  if (!target || (actor.user.role === "HR_ADMIN" && target.role === Role.SUPER_ADMIN)) {
    throw new Error("Unable to create this password reset.");
  }

  const rawToken = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const requestHeaders = await headers();

  await prisma.$transaction(async (transaction) => {
    await transaction.authToken.updateMany({
      where: {
        userId: target.id,
        purpose: TokenPurpose.PASSWORD_RESET,
        usedAt: null,
      },
      data: { usedAt: now },
    });

    await transaction.authToken.create({
      data: {
        tokenHash: hashToken(rawToken),
        purpose: TokenPurpose.PASSWORD_RESET,
        userId: target.id,
        createdById: actor.user.id,
        expiresAt,
      },
    });

    await transaction.auditLog.create({
      data: {
        action: AuditAction.PASSWORD_RESET_REQUESTED,
        success: true,
        actorId: actor.user.id,
        subjectId: target.id,
        ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: requestHeaders.get("user-agent"),
      },
    });
  });

  return {
    resetUrl: `${getBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`,
    expiresAt,
  };
}

export async function resetPassword(input: unknown) {
  return resetUserPassword(input);
}

import { createHash } from "node:crypto";
import { z } from "zod";
import argon2 from "argon2";
import { AuditAction, TokenPurpose, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const passwordSetupSchema = z
  .object({
    token: z.string().min(1).max(256),
    password: z.string().min(12, "Password must be at least 12 characters.").max(128),
    confirmation: z.string(),
  })
  .refine((input) => input.password === input.confirmation, {
    message: "Passwords do not match.",
    path: ["confirmation"],
  });

type PasswordSetupResult =
  | { success: true }
  | { success: false; message: string };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function resetUserPassword(input: unknown): Promise<PasswordSetupResult> {
  const parsed = passwordSetupSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Enter a valid password of at least 12 characters." };
  }

  const tokenHash = hashToken(parsed.data.token);
  const now = new Date();
  const passwordHash = await argon2.hash(parsed.data.password);

  const consumed = await prisma.$transaction(async (transaction) => {
    const token = await transaction.authToken.findFirst({
      where: {
        tokenHash,
        purpose: TokenPurpose.PASSWORD_RESET,
        usedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true, userId: true },
    });

    if (!token) {
      return false;
    }

    const claimedToken = await transaction.authToken.updateMany({
      where: {
        id: token.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claimedToken.count !== 1) {
      return false;
    }

    const user = await transaction.user.findUnique({
      where: { id: token.userId },
      select: { id: true },
    });

    if (!user) {
      return false;
    }

    const credentialAccount = await transaction.account.findFirst({
      where: {
        userId: user.id,
        providerId: "credential",
      },
      select: { id: true },
    });

    if (!credentialAccount) {
      return false;
    }

    await transaction.account.update({
      where: { id: credentialAccount.id },
      data: { password: passwordHash },
    });

    await transaction.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.ACTIVE,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await transaction.session.deleteMany({
      where: { userId: user.id },
    });

    await transaction.auditLog.create({
      data: {
        action: AuditAction.PASSWORD_CHANGED,
        success: true,
        subjectId: user.id,
        metadata: { method: "admin_reset" },
      },
    });

    return true;
  });

  return consumed
    ? { success: true }
    : { success: false, message: "This reset link is invalid or has expired." };
}

export async function setInvitedUserPassword(input: unknown): Promise<PasswordSetupResult> {
  const parsed = passwordSetupSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Enter a valid password of at least 12 characters." };
  }

  const tokenHash = hashToken(parsed.data.token);
  const now = new Date();
  const passwordHash = await argon2.hash(parsed.data.password);

  const consumed = await prisma.$transaction(async (transaction) => {
    const token = await transaction.authToken.findFirst({
      where: {
        tokenHash,
        purpose: TokenPurpose.INVITATION,
        usedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true, userId: true },
    });

    if (!token) {
      return false;
    }

    const claimedToken = await transaction.authToken.updateMany({
      where: {
        id: token.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claimedToken.count !== 1) {
      return false;
    }

    const invitedUser = await transaction.user.findFirst({
      where: {
        id: token.userId,
        status: UserStatus.INVITED,
      },
      select: { id: true },
    });

    if (!invitedUser) {
      return false;
    }

    const credentialAccount = await transaction.account.findFirst({
      where: {
        userId: invitedUser.id,
        providerId: "credential",
      },
      select: { id: true },
    });

    if (!credentialAccount) {
      return false;
    }

    await transaction.account.update({
      where: { id: credentialAccount.id },
      data: { password: passwordHash },
    });

    await transaction.user.update({
      where: { id: invitedUser.id },
      data: {
        status: UserStatus.ACTIVE,
        emailVerified: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    await transaction.session.deleteMany({
      where: { userId: invitedUser.id },
    });

    await transaction.auditLog.create({
      data: {
        action: AuditAction.PASSWORD_CHANGED,
        success: true,
        subjectId: invitedUser.id,
        metadata: { method: "invitation" },
      },
    });

    return true;
  });

  return consumed
    ? { success: true }
    : { success: false, message: "This setup link is invalid or has expired." };
}

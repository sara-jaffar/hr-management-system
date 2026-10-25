import { createHash, randomBytes, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { AuditAction, Role, TokenPurpose, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-authorization";

const inviteInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(320),
  role: z.enum(["HR_ADMIN", "MANAGER", "EMPLOYEE"]),
});

export type InviteInput = z.infer<typeof inviteInputSchema>;

type InviteResult = {
  inviteUrl: string;
  expiresAt: Date;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getBaseUrl(): string {
  const baseUrl = process.env.BETTER_AUTH_URL;

  if (!baseUrl) {
    throw new Error("BETTER_AUTH_URL must be configured before creating invitations.");
  }

  return baseUrl.replace(/\/$/, "");
}

export async function deliverInvite(inviteUrl: string): Promise<void> {
  // Email delivery will be added here later. The URL is returned to the caller once.
  void inviteUrl;
}

export async function createInvite(input: unknown): Promise<InviteResult> {
  const actor = await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  const parsed = inviteInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error("Invalid invitation details.");
  }

  const requestedRole = parsed.data.role;
  if (actor.user.role === "HR_ADMIN" && requestedRole === "HR_ADMIN") {
    throw new Error("HR administrators can invite managers and employees only.");
  }

  const email = parsed.data.email.toLowerCase();
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new Error("Unable to create this invitation.");
  }

  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const requestHeaders = await headers();
  const ipAddress = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = requestHeaders.get("user-agent");

  const userId = randomUUID();
  const now = new Date();

  await prisma.$transaction(async (transaction) => {
    await transaction.user.create({
      data: {
        id: userId,
        name: parsed.data.name,
        email,
        role: Role[requestedRole],
        status: UserStatus.INVITED,
        createdAt: now,
        updatedAt: now,
      },
    });

    await transaction.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        createdAt: now,
        updatedAt: now,
      },
    });

    await transaction.authToken.updateMany({
      where: {
        userId,
        purpose: TokenPurpose.INVITATION,
        usedAt: null,
      },
      data: { usedAt: now },
    });

    await transaction.authToken.create({
      data: {
        tokenHash: hashToken(rawToken),
        purpose: TokenPurpose.INVITATION,
        userId,
        createdById: actor.user.id,
        expiresAt,
      },
    });

    await transaction.auditLog.create({
      data: {
        action: AuditAction.INVITE_CREATED,
        success: true,
        actorId: actor.user.id,
        subjectId: userId,
        ipAddress,
        userAgent,
        metadata: { role: requestedRole },
      },
    });
  });

  const inviteUrl = `${getBaseUrl()}/set-password?token=${encodeURIComponent(rawToken)}`;
  await deliverInvite(inviteUrl);

  return { inviteUrl, expiresAt };
}

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { AuditAction, Role, TokenPurpose, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-authorization";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const inviteInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(320),
  role: z.enum(["HR_ADMIN", "MANAGER", "EMPLOYEE"]),
});

export type InviteInput = z.infer<typeof inviteInputSchema>;
export type InviteRole = InviteInput["role"];

type InviteResult = {
  inviteUrl: string;
  expiresAt: Date;
};

const DEFAULT_TTL_HOURS = 48;

export class DuplicateUserError extends Error {}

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

export function buildInviteUrl(rawToken: string): string {
  return `${getBaseUrl()}/set-password?token=${encodeURIComponent(rawToken)}`;
}

export async function requestContext() {
  const requestHeaders = await headers();
  return {
    ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: requestHeaders.get("user-agent"),
  };
}

export async function deliverInvite(inviteUrl: string): Promise<void> {
  // Email delivery will be added here later. The URL is returned to the caller once.
  void inviteUrl;
}

// Replaces any unused invitation token with a fresh one. Only the hash is stored,
// so the raw token must be shown to the person who needs it right away.
async function issueToken(tx: Tx, userId: string, actorId: string, ttlHours: number) {
  const now = new Date();
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

  await tx.authToken.updateMany({
    where: { userId, purpose: TokenPurpose.INVITATION, usedAt: null },
    data: { usedAt: now },
  });
  await tx.authToken.create({
    data: {
      tokenHash: hashToken(rawToken),
      purpose: TokenPurpose.INVITATION,
      userId,
      createdById: actorId,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

// Creates the user, credential account, token and audit entry inside the caller's transaction.
export async function createInvitationRecords(
  tx: Tx,
  args: {
    actorId: string;
    name: string;
    email: string;
    role: InviteRole;
    ttlHours?: number;
    ipAddress: string | null;
    userAgent: string | null;
    metadata?: Record<string, string>;
  },
): Promise<{ userId: string; rawToken: string; expiresAt: Date }> {
  const email = args.email.toLowerCase();
  const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new DuplicateUserError("A user with this email already exists.");

  const userId = randomUUID();
  const now = new Date();

  await tx.user.create({
    data: {
      id: userId,
      name: args.name,
      email,
      role: Role[args.role],
      status: UserStatus.INVITED,
      createdAt: now,
      updatedAt: now,
    },
  });

  await tx.account.create({
    data: {
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      createdAt: now,
      updatedAt: now,
    },
  });

  const { rawToken, expiresAt } = await issueToken(tx, userId, args.actorId, args.ttlHours ?? DEFAULT_TTL_HOURS);

  await tx.auditLog.create({
    data: {
      action: AuditAction.INVITE_CREATED,
      success: true,
      actorId: args.actorId,
      subjectId: userId,
      ipAddress: args.ipAddress,
      userAgent: args.userAgent,
      before: {},
      after: { status: UserStatus.INVITED },
      metadata: { role: args.role, ...args.metadata },
    },
  });

  return { userId, rawToken, expiresAt };
}

// New link for someone who has not set a password yet (for example the first link was lost).
export async function reissueInvitation(
  tx: Tx,
  args: {
    userId: string;
    actorId: string;
    ttlHours?: number;
    ipAddress: string | null;
    userAgent: string | null;
  },
): Promise<{ rawToken: string; expiresAt: Date }> {
  const user = await tx.user.findFirst({
    where: { id: args.userId, status: UserStatus.INVITED },
    select: { id: true },
  });
  if (!user) throw new Error("This person has already set a password.");

  const issued = await issueToken(tx, user.id, args.actorId, args.ttlHours ?? DEFAULT_TTL_HOURS);

  await tx.auditLog.create({
    data: {
      action: AuditAction.INVITE_CREATED,
      success: true,
      actorId: args.actorId,
      subjectId: user.id,
      ipAddress: args.ipAddress,
      userAgent: args.userAgent,
      before: { status: UserStatus.INVITED, invitation: "previous_token" },
      after: { status: UserStatus.INVITED, invitation: "new_token" },
      metadata: { reissued: "true" },
    },
  });

  return issued;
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

  const context = await requestContext();

  let created: { userId: string; rawToken: string; expiresAt: Date };
  try {
    created = await prisma.$transaction((tx) =>
      createInvitationRecords(tx, {
        actorId: actor.user.id,
        name: parsed.data.name,
        email: parsed.data.email,
        role: requestedRole,
        ...context,
      }),
    );
  } catch (err) {
    // Same generic message as before, so this form cannot be used to probe which emails exist.
    if (err instanceof DuplicateUserError) throw new Error("Unable to create this invitation.");
    throw err;
  }

  const inviteUrl = buildInviteUrl(created.rawToken);
  await deliverInvite(inviteUrl);

  return { inviteUrl, expiresAt: created.expiresAt };
}
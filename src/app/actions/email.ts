"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { AuditAction } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { requirePermission, requireSession } from "@/lib/auth-authorization";
import { deliverEmail } from "@/lib/email";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export type SentInfo = { sentAt: string; provider: string; sentByName: string | null };
export type SendOutcome =
  | { ok: true; sentAt: string; provider: string; sentByName: string | null }
  | { ok: false; message: string; alreadySent?: boolean };

const statusSchema = z.object({
  to: z.string().trim().email().max(320),
  template: z.string().trim().min(1).max(60),
  draftBody: z.string().max(10_000),
});

const sendSchema = statusSchema.extend({
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(10_000),
  force: z.boolean().default(false),
});

// Same template + recipient + original draft text = the same email.
function refKeyOf(input: { to: string; template: string; draftBody: string }): string {
  return createHash("sha256")
    .update([input.template, input.to.toLowerCase(), input.draftBody].join("\n"))
    .digest("hex");
}

export async function getEmailStatus(input: unknown): Promise<SentInfo | null> {
  const session = await requireSession();
  if (!hasPermission(session.user.role, "recruitment:manage")) return null;
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return null;

  const row = await prisma.emailLog.findFirst({
    where: { refKey: refKeyOf(parsed.data), status: "SENT" },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, provider: true, sentBy: { select: { name: true } } },
  });
  return row
    ? { sentAt: row.createdAt.toISOString(), provider: row.provider, sentByName: row.sentBy?.name ?? null }
    : null;
}

export async function sendEmail(input: unknown): Promise<SendOutcome> {
  const session = await requirePermission("recruitment:manage");
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the recipient, subject and message." };

  const { to, subject, body, template, draftBody, force } = parsed.data;
  const refKey = refKeyOf({ to, template, draftBody });

  if (!force) {
    const existing = await prisma.emailLog.findFirst({
      where: { refKey, status: "SENT" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (existing) {
      return {
        ok: false,
        alreadySent: true,
        message: `This email was already sent on ${existing.createdAt.toISOString().slice(0, 10)}.`,
      };
    }
  }

  const result = await deliverEmail({ to, subject, text: body });

  const log = await prisma.emailLog.create({
    data: {
      toEmail: to,
      subject,
      template,
      refKey,
      provider: result.provider,
      status: result.ok ? "SENT" : "FAILED",
      error: result.ok ? null : result.error,
      providerId: result.ok ? result.providerId : null,
      sentById: session.user.id,
    },
    select: { createdAt: true },
  });
  await audit({
    action: result.ok ? AuditAction.EMAIL_SENT : AuditAction.EMAIL_FAILED,
    success: result.ok,
    actorId: session.user.id,
    metadata: { template, provider: result.provider, to, resend: force },
  });

  return result.ok
    ? {
        ok: true,
        sentAt: log.createdAt.toISOString(),
        provider: result.provider,
        sentByName: session.user.name ?? null,
      }
    : { ok: false, message: `Could not send: ${result.error}. You can still copy the message.` };
}
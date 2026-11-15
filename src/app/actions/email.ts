"use server";

import { z } from "zod";
import { AuditAction } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth-authorization";
import { deliverEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const sendSchema = z.object({
  to: z.string().trim().email().max(320),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(10_000),
  template: z.string().trim().min(1).max(60),
});

export async function sendEmail(input: unknown): Promise<{ ok: true } | { ok: false; message: string }> {
  const session = await requirePermission("recruitment:manage");
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the recipient, subject and message." };

  const { to, subject, body, template } = parsed.data;
  const result = await deliverEmail({ to, subject, text: body });

  await prisma.emailLog.create({
    data: {
      toEmail: to,
      subject,
      template,
      provider: result.provider,
      status: result.ok ? "SENT" : "FAILED",
      error: result.ok ? null : result.error,
      providerId: result.ok ? result.providerId : null,
      sentById: session.user.id,
    },
  });
  await audit({
    action: result.ok ? AuditAction.EMAIL_SENT : AuditAction.EMAIL_FAILED,
    success: result.ok,
    actorId: session.user.id,
    metadata: { template, provider: result.provider, to },
  });

  return result.ok
    ? { ok: true }
    : { ok: false, message: `Could not send: ${result.error}. You can still copy the message.` };
}
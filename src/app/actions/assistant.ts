"use server";

import { z } from "zod";
import { AuditAction } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { requireSession } from "@/lib/auth-authorization";
import { runAssistant } from "@/lib/assistant";
import { prisma } from "@/lib/prisma";

const inputSchema = z.object({
  message: z.string().trim().min(1).max(500),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(2000) }))
    .max(10)
    .default([]),
});

const MAX_PER_MINUTE = 8; // keeps the free Gemini quota safe

export async function askAssistant(
  input: unknown,
): Promise<{ ok: true; reply: string } | { ok: false; message: string }> {
  const session = await requireSession();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Ask a question of up to 500 characters." };

  const recent = await prisma.auditLog.count({
    where: {
      action: AuditAction.AI_ASSISTANT_QUERY,
      actorId: session.user.id,
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
  });
  if (recent >= MAX_PER_MINUTE) return { ok: false, message: "Slow down a little and try again in a minute." };

  try {
    const result = await runAssistant(
      { userId: session.user.id, role: session.user.role },
      parsed.data.history,
      parsed.data.message,
    );
    await audit({
      action: AuditAction.AI_ASSISTANT_QUERY,
      actorId: session.user.id,
      metadata: { question: parsed.data.message.slice(0, 200), tools: result.tools },
    });
    return { ok: true, reply: result.reply };
  } catch (err) {
    console.error("[assistant]", err);
    return { ok: false, message: "The assistant is unavailable right now. Please try again." };
  }
}
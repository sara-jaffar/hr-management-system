import "server-only";
import { headers } from "next/headers";
import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

// Works with `prisma` or a transaction client (`tx`).
type Db = Pick<typeof prisma, "auditLog">;
type Json = Prisma.InputJsonValue;

export type AuditInput = {
  action: AuditAction;
  success?: boolean;
  actorId?: string | null;
  subjectId?: string | null;
  entityType?: string;
  entityId?: string;
  before?: Json;
  after?: Json;
  metadata?: Json;
};

async function requestInfo() {
  try {
    const h = await headers();
    return {
      ipAddress: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: h.get("user-agent"),
    };
  } catch {
    return { ipAddress: null, userAgent: null }; // called outside a request (scripts, tests)
  }
}

export async function audit(input: AuditInput, db: Db = prisma): Promise<void> {
  const info = await requestInfo();
  await db.auditLog.create({
    data: {
      action: input.action,
      success: input.success ?? true,
      actorId: input.actorId ?? null,
      subjectId: input.subjectId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      before: input.before,
      after: input.after,
      metadata: input.metadata,
      ...info,
    },
  });
}
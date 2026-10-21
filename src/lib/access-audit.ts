import { AuditAction } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export async function recordDeniedAccess(
  requestHeaders: Headers,
  details: {
    actorId: string;
    permission: string;
    path?: string;
  },
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action: AuditAction.ACCESS_DENIED,
      success: false,
      actorId: details.actorId,
      ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: requestHeaders.get("user-agent"),
      metadata: {
        permission: details.permission,
        path: details.path ?? null,
      },
    },
  });
}

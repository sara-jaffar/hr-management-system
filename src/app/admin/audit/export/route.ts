import { NextResponse } from "next/server";
import { AuditAction } from "@/generated/prisma/enums";
import { AuthorizationError, requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

// Prefix risky cells with ' so spreadsheets never run them as formulas.
function cell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  } catch (err) {
    if (err instanceof AuthorizationError) return new NextResponse("Forbidden", { status: 403 });
    throw err;
  }

  const raw = new URL(request.url).searchParams.get("action");
  const action = raw && (Object.values(AuditAction) as string[]).includes(raw) ? (raw as AuditAction) : undefined;

  const rows = await prisma.auditLog.findMany({
    where: action ? { action } : {},
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: { actor: { select: { email: true } }, subject: { select: { email: true } } },
  });

  const lines = [
    ["when", "action", "success", "actor", "subject", "entity", "ip", "metadata"].join(","),
    ...rows.map((r) =>
      [
        r.createdAt.toISOString(), r.action, r.success, r.actor?.email, r.subject?.email,
        r.entityType ? `${r.entityType}:${r.entityId ?? ""}` : "", r.ipAddress,
        r.metadata ? JSON.stringify(r.metadata) : "",
      ].map(cell).join(","),
    ),
  ];

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="audit-log.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
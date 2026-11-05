import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

// A manager can open the CV of shortlisted candidates for jobs in their own department, nothing else.
export async function GET(request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  let userId: string;
  let isHr = false;
  try {
    const session = await requirePermission("recruitment:review");
    userId = session.user.id;
    isHr = session.user.role === "HR_ADMIN";
  } catch (err) {
    if (err instanceof AuthorizationError) return new NextResponse("Forbidden", { status: 403 });
    throw err; // redirects (not logged in) must propagate
  }

  const { matchId } = await params;
  const match = await prisma.jobMatch.findFirst({
    where: {
      id: matchId,
      stage: { not: "SUGGESTED" },
    ...(isHr ? {} : { job: { department: { deletedAt: null, manager: { userId, deletedAt: null } } } }),
    },
    select: { candidate: { select: { fileName: true, file: { select: { data: true } } } } },
  });
  const file = match?.candidate.file;
  if (!file) return new NextResponse("Not found", { status: 404 });

  const body = Buffer.from(file.data);
  const download = new URL(request.url).searchParams.get("download") === "1";
  const fileName = match.candidate.fileName.endsWith(".pdf") ? match.candidate.fileName : `${match.candidate.fileName}.pdf`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${fileName.replace(/["\r\n]/g, "")}"`,
      "Content-Length": String(body.length),
      "Cache-Control": "private, no-store",
    },
  });
}
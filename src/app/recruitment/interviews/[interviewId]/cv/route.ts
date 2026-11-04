import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

// Interviewers have no access to the general CV route, only to the CV of a candidate
// they were assigned to interview.
export async function GET(_request: Request, { params }: { params: Promise<{ interviewId: string }> }) {
  let userId: string;
  try {
    const session = await requirePermission("recruitment:interview");
    userId = session.user.id;
  } catch (err) {
    if (err instanceof AuthorizationError) return new NextResponse("Forbidden", { status: 403 });
    throw err; // redirects (not logged in) must propagate
  }

  const { interviewId } = await params;
  const interview = await prisma.interview.findFirst({
    where: { id: interviewId, interviewerId: userId },
    select: { match: { select: { candidate: { select: { file: { select: { data: true } } } } } } },
  });
  const file = interview?.match.candidate.file;
  if (!file) return new NextResponse("Not found", { status: 404 });

  const body = new Uint8Array(file.data);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="cv.pdf"',
      "Content-Length": String(body.length),
      "Cache-Control": "private, no-store",
    },
  });
}
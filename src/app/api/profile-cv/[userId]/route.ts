import { NextResponse } from "next/server";
import { AuthorizationError, requireRole } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  try {
    await requireRole(["SUPER_ADMIN", "HR_ADMIN"]);
  } catch (error) {
    if (error instanceof AuthorizationError) return new NextResponse("Forbidden", { status: 403 });
    throw error;
  }
  const { userId } = await params;
  const profile = await prisma.employeeProfile.findUnique({
    where: { userId },
    select: { cvFileName: true, cvFile: { select: { data: true } } },
  });
  if (!profile?.cvFile) return new NextResponse("Not found", { status: 404 });
  const body = Buffer.from(profile.cvFile.data);
  const name = profile.cvFileName ?? "cv.pdf";
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name.replace(/["\\\r\n]/g, "")}"`,
      "Content-Length": String(body.length),
      "Cache-Control": "private, no-store",
    },
  });
}

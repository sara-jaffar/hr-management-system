import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/auth-authorization";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ candidateId: string }> },
) {
  try {
    await requirePermission("recruitment:view");
  } catch (err) {
    if (err instanceof AuthorizationError) return new NextResponse("Forbidden", { status: 403 });
    throw err; // redirects (not logged in) must propagate
  }

  const { candidateId } = await params;
  const file = await prisma.candidateFile.findUnique({
    where: { candidateId },
    select: { data: true, candidate: { select: { fileName: true } } },
  });
  if (!file) return new NextResponse("Not found", { status: 404 });

  const download = new URL(request.url).searchParams.get("download") === "1";
  const name = /\.pdf$/i.test(file.candidate.fileName) ? file.candidate.fileName : `${file.candidate.fileName}.pdf`;
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const body = new Uint8Array(file.data);

  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="cv.pdf"; filename*=UTF-8''${encoded}`,
      "Content-Length": String(body.length),
      "Cache-Control": "private, no-store",
    },
  });
}
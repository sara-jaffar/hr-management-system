import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { recordDeniedAccess } from "@/lib/access-audit";
import {
  hasPermission,
  isUserRole,
  permissionForPath,
} from "@/lib/permissions";

const protectedPaths = [
  "/",
  "/attendance",
  "/employees",
  "/payroll",
  "/dashboard",
  "/account",
  "/admin",
];

function isProtectedPath(pathname: string): boolean {
  return protectedPaths.some(
    (path) => pathname === path || (path !== "/" && pathname.startsWith(`${path}/`)),
  );
}

export async function proxy(request: NextRequest) {
  if (!isProtectedPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("returnTo", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  const permission = permissionForPath(request.nextUrl.pathname);
  if (!isUserRole(session.user.role)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (permission && !hasPermission(session.user.role, permission)) {
    await recordDeniedAccess(request.headers, {
      actorId: session.user.id,
      permission,
      path: request.nextUrl.pathname,
    });
    return NextResponse.redirect(new URL("/403", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/attendance/:path*",
    "/employees/:path*",
    "/payroll/:path*",
    "/dashboard/:path*",
    "/account/:path*",
    "/admin/:path*",
  ],
};

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { recordDeniedAccess } from "@/lib/access-audit";
import {
  hasPermission,
  isUserRole,
  permissionForPath,
} from "@/lib/permissions";
import { dashboardRoles, landingPathForRole } from "@/lib/role-routes";

const protectedPaths = [
  "/",
  "/attendance",
  "/employees",
  "/payroll",
  "/leave",
  "/recruitment",
  "/dashboard",
  "/account",
  "/profile",
  "/admin",
];

function isProtectedPath(pathname: string): boolean {
  return protectedPaths.some(
    (path) => pathname === path || (path !== "/" && pathname.startsWith(`${path}/`)),
  );
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (pathname === "/login") {
    if (session && isUserRole(session.user.role)) {
      return NextResponse.redirect(new URL(landingPathForRole(session.user.role), request.url));
    }
    return NextResponse.next();
  }

  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    const callbackUrl = `${pathname}${request.nextUrl.search}`;
    loginUrl.searchParams.set("callbackUrl", callbackUrl);
    return NextResponse.redirect(loginUrl);
  }

  const permission = permissionForPath(pathname);
  if (!isUserRole(session.user.role)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const allowedDashboardRoles = dashboardRoles[pathname];
  if (allowedDashboardRoles && !allowedDashboardRoles.includes(session.user.role)) {
    await recordDeniedAccess(request.headers, {
      actorId: session.user.id,
      permission: `dashboard:${pathname.slice(1)}`,
      path: pathname,
    });
    return NextResponse.redirect(new URL("/403", request.url));
  }

  if (permission && !hasPermission(session.user.role, permission)) {
    await recordDeniedAccess(request.headers, {
      actorId: session.user.id,
      permission,
      path: pathname,
    });
    return NextResponse.redirect(new URL("/403", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/attendance/:path*",
    "/employees/:path*",
    "/payroll/:path*",
    "/leave/:path*",
    "/recruitment/:path*",
    "/dashboard/:path*",
    "/account/:path*",
    "/profile/:path*",
    "/admin/:path*",
    "/manager/:path*",
    "/employee/:path*",
  ],
};
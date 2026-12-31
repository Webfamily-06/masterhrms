import { NextRequest, NextResponse } from "next/server";

/**
 * P2-AUTH-015: Lightweight Next.js Server-Side Auth Guard Middleware.
 *
 * Strictly protects authenticated workspace prefixes (`/tenant`, `/hr`, `/me`,
 * `/super`, `/pos`, `/crm`) without ever interfering with public pages, API
 * proxies, static assets, `/login`, `/super06`, `/register`, `/book`,
 * `/tenant/activate`, `/tenant/setup-password`, or cross-origin handoff flows.
 */

const PROTECTED_PREFIXES = ["/tenant", "/hr", "/me", "/super", "/pos", "/crm"] as const;

const PUBLIC_SUBROUTES = new Set([
  "/tenant/activate",
  "/tenant/setup-password",
  "/super06",
  "/super-login",
]);

const HANDOFF_QUERY_PARAMS = ["code", "handoff", "impersonate", "token"] as const;

function matchesProtectedPrefix(pathname: string): boolean {
  if (PUBLIC_SUBROUTES.has(pathname)) return false;
  for (const pub of PUBLIC_SUBROUTES) {
    if (pathname.startsWith(`${pub}/`)) return false;
  }
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function middleware(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;

  if (!matchesProtectedPrefix(pathname)) {
    return NextResponse.next();
  }

  // Allow active cross-origin handoff / impersonation / invitation transitions
  for (const param of HANDOFF_QUERY_PARAMS) {
    if (searchParams.has(param)) {
      return NextResponse.next();
    }
  }

  const accessCookie = request.cookies.get("hrms_auth_token")?.value;
  const refreshCookie = request.cookies.get("hrms_refresh_token")?.value;

  if (accessCookie || refreshCookie) {
    return NextResponse.next();
  }

  const isSuperRoute = pathname === "/super" || pathname.startsWith("/super/");
  const loginPath = isSuperRoute ? "/super06" : "/login";
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = loginPath;
  redirectUrl.search = "";
  const fullTarget = `${pathname}${search || ""}`;
  if (fullTarget.startsWith("/") && !fullTarget.startsWith("//")) {
    redirectUrl.searchParams.set("redirect", fullTarget);
  }

  return NextResponse.redirect(redirectUrl);
}

export const config = {
  matcher: [
    "/tenant/:path*",
    "/hr/:path*",
    "/me/:path*",
    "/super/:path*",
    "/pos/:path*",
    "/crm/:path*",
    "/tenant",
    "/hr",
    "/me",
    "/super",
    "/pos",
    "/crm",
  ],
};

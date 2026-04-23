import { NextResponse } from "next/server";
import { auth } from "@/server/auth";

export default auth((req) => {
  const path = req.nextUrl.pathname;
  const isPublic =
    path === "/" ||
    path.startsWith("/login") ||
    path.startsWith("/accept-invite") ||
    path.startsWith("/api/auth") ||
    path.startsWith("/api/webhooks");

  if (isPublic) return NextResponse.next();

  if (!req.auth) {
    const url = new URL("/login", req.url);
    url.searchParams.set("callbackUrl", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  // Authenticated but without a team → send to onboarding, except when already there.
  const hasTeam = !!(req.auth.user as { teamId?: string | null } | undefined)?.teamId;
  if (!hasTeam && !path.startsWith("/onboarding")) {
    return NextResponse.redirect(new URL("/onboarding", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};

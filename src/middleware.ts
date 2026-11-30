import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSession, sessionCookieOptions, signSession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/api/health" || path === "/manifest.webmanifest") return NextResponse.next();
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  const isLogin = path === "/login";
  if (!session && !isLogin) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL("/login", req.url);
    if (req.cookies.get(SESSION_COOKIE)) url.searchParams.set("alasan", "idle");
    const res = NextResponse.redirect(url);
    res.cookies.delete(SESSION_COOKIE);
    return res;
  }
  if (session && isLogin) return NextResponse.redirect(new URL("/dashboard", req.url));
  const res = NextResponse.next();
  // Sesi bergeser: setiap ada permintaan (paling sering 1x/menit) masa berlaku diperpanjang.
  if (session && Date.now() / 1000 - session.iat > 60) {
    res.cookies.set(SESSION_COOKIE, await signSession(session.user), sessionCookieOptions());
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon).*)"] };

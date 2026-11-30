import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "csms_session";

/** Menit tanpa aktivitas sebelum keluar otomatis (env SESSION_IDLE_MINUTES, default 30). */
export function idleMinutes() {
  const n = Number(process.env.SESSION_IDLE_MINUTES);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 24 * 60) : 30;
}

function key() {
  const secret = process.env.AUTH_SECRET || "dev-secret-ganti-di-produksi-minimal-32-karakter";
  return new TextEncoder().encode(secret);
}

export async function signSession(username: string) {
  return new SignJWT({ sub: username })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${idleMinutes() * 60}s`)
    .sign(key());
}

/** Kembalikan username dan waktu token dibuat (detik), atau null bila tidak valid/kedaluwarsa. */
export async function readSession(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return typeof payload.sub === "string" ? { user: payload.sub, iat: payload.iat ?? 0 } : null;
  } catch {
    return null;
  }
}

export async function verifySession(token: string | undefined) {
  return (await readSession(token))?.user ?? null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
    path: "/",
    // cookie ikut kedaluwarsa bersama token; diperpanjang setiap ada aktivitas
    maxAge: idleMinutes() * 60,
  };
}

import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "csms_session";

/** Menit tanpa aktivitas sebelum keluar otomatis (env SESSION_IDLE_MINUTES, default 30). */
export function idleMinutes() {
  const n = Number(process.env.SESSION_IDLE_MINUTES);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 24 * 60) : 30;
}

export const MIN_SECRET_LENGTH = 32;

export class AuthConfigError extends Error {}

/** True bila berjalan sebagai produksi (Vercel atau `next start`). */
export function isProduction() {
  return process.env.NODE_ENV === "production" || !!process.env.VERCEL;
}

/** Cek AUTH_SECRET: di produksi wajib ada dan minimal 32 karakter (tidak ada kunci cadangan). */
export function authSecretProblem(): string | null {
  const secret = process.env.AUTH_SECRET?.trim() ?? "";
  if (!isProduction()) return null;
  if (!secret) return "AUTH_SECRET belum diisi di Environment Variables.";
  if (secret.length < MIN_SECRET_LENGTH) return `AUTH_SECRET terlalu pendek (minimal ${MIN_SECRET_LENGTH} karakter).`;
  return null;
}

function key() {
  const problem = authSecretProblem();
  if (problem) throw new AuthConfigError(problem);
  // Kunci khusus pengembangan lokal (NODE_ENV=development); tidak pernah dipakai di produksi.
  const secret = process.env.AUTH_SECRET?.trim() || "dev-only-secret-tidak-dipakai-di-produksi";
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
    // INSECURE_COOKIE hanya untuk uji lokal; diabaikan di Vercel.
    secure: isProduction() && !(process.env.INSECURE_COOKIE === "1" && !process.env.VERCEL),
    path: "/",
    // cookie ikut kedaluwarsa bersama token; diperpanjang setiap ada aktivitas
    maxAge: idleMinutes() * 60,
  };
}

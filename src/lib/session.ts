import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "csms_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 hari

function key() {
  const secret = process.env.AUTH_SECRET || "dev-secret-ganti-di-produksi-minimal-32-karakter";
  return new TextEncoder().encode(secret);
}

export async function signSession(username: string) {
  return new SignJWT({ sub: username })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
  path: "/",
  maxAge: MAX_AGE,
};

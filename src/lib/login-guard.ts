import bcrypt from "bcryptjs";
import type { DB } from "@/db";

/** Batas percobaan login: 5 kali gagal dalam 15 menit -> dikunci 15 menit (per username dan per alamat IP). */
export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60_000;
export const LOCK_MS = 15 * 60_000;

/** Hash palsu agar waktu respons sama walau username tidak ada (tidak membocorkan username yang valid). */
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);

/** Password lemah yang wajib diganti setelah login. */
export const WEAK_PASSWORDS = new Set(["admin123", "admin", "password", "123456", "12345678", "admin1234"]);
export const MIN_PASSWORD_LENGTH = 8;

export function isWeakPassword(pw: string) {
  return pw.length < MIN_PASSWORD_LENGTH || WEAK_PASSWORDS.has(pw.toLowerCase());
}

function keys(username: string, ip: string) {
  return [`user:${username.trim().toLowerCase()}`, `ip:${ip}`];
}

/** Sisa waktu kunci (ms), 0 bila tidak terkunci. */
export async function lockedFor(db: DB, username: string, ip: string, now = Date.now()) {
  let max = 0;
  for (const k of keys(username, ip)) {
    const r = await db.get<{ locked_until: number }>("SELECT locked_until FROM login_attempts WHERE attempt_key=?", k);
    if (r && r.locked_until > now) max = Math.max(max, r.locked_until - now);
  }
  return max;
}

export async function recordFailure(db: DB, username: string, ip: string, now = Date.now()) {
  for (const k of keys(username, ip)) {
    const r = await db.get<{ failures: number; first_failure_at: number }>(
      "SELECT failures, first_failure_at FROM login_attempts WHERE attempt_key=?",
      k,
    );
    const fresh = !r || now - r.first_failure_at > WINDOW_MS;
    const failures = fresh ? 1 : r!.failures + 1;
    const first = fresh ? now : r!.first_failure_at;
    const locked = failures >= MAX_FAILURES ? now + LOCK_MS : 0;
    await db.run(
      `INSERT INTO login_attempts (attempt_key, failures, first_failure_at, locked_until) VALUES (?, ?, ?, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET failures=excluded.failures, first_failure_at=excluded.first_failure_at, locked_until=excluded.locked_until`,
      k, failures, first, locked,
    );
  }
}

export async function clearFailures(db: DB, username: string, ip: string) {
  for (const k of keys(username, ip)) await db.run("DELETE FROM login_attempts WHERE attempt_key=?", k);
}

/**
 * Cek username & password dengan waktu yang sama untuk username ada/tidak ada.
 * Mengembalikan username bila cocok.
 */
export async function checkPassword(db: DB, username: string, password: string) {
  const row = await db.get<{ username: string; password_hash: string }>("SELECT username, password_hash FROM users WHERE username=?", username);
  const ok = bcrypt.compareSync(password, row?.password_hash ?? DUMMY_HASH);
  return ok && row ? row.username : null;
}

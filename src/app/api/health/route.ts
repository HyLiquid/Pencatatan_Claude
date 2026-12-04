import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { SESSION_COOKIE, authSecretProblem, verifySession } from "@/lib/session";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/**
 * Cek kesehatan.
 * - Tanpa login: hanya { ok: true/false } — tidak membocorkan konfigurasi, host database, atau pesan error.
 * - Sudah login: tambahan diagnosis (tanpa nilai rahasia) untuk membantu mencari masalah.
 */
export async function GET() {
  const user = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  let ok = true;
  let error: string | null = null;
  let counts: { slot?: number; akun?: number } = {};
  const secretProblem = authSecretProblem();
  if (secretProblem) {
    ok = false;
    error = secretProblem;
  }
  try {
    const db = await getDb();
    const slot = (await db.get<{ c: number }>("SELECT COUNT(*) c FROM slots WHERE is_active=1"))?.c;
    const akun = (await db.get<{ c: number }>("SELECT COUNT(*) c FROM accounts"))?.c;
    counts = { slot, akun };
  } catch (e) {
    ok = false;
    error = error ?? (e as Error).message;
    console.error("[health]", e);
  }
  if (!user) return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers: noStore });
  return NextResponse.json(
    {
      ok,
      database_url_terisi: !!process.env.TURSO_DATABASE_URL?.trim(),
      auth_token_terisi: !!process.env.TURSO_AUTH_TOKEN?.trim(),
      auth_secret_ok: !secretProblem,
      ...counts,
      error,
    },
    { status: ok ? 200 : 503, headers: noStore },
  );
}

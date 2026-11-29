import { NextResponse } from "next/server";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

/** Cek koneksi database (tanpa login). Tidak menampilkan token/rahasia. */
export async function GET() {
  const url = process.env.TURSO_DATABASE_URL?.trim() ?? "";
  const info = {
    database_url_terisi: !!url,
    database_host: url ? url.replace(/^\w+:\/\//, "").split("/")[0] : null,
    auth_token_terisi: !!process.env.TURSO_AUTH_TOKEN?.trim(),
    auth_secret_terisi: !!process.env.AUTH_SECRET,
  };
  try {
    const db = await getDb();
    const slots = await db.get<{ c: number }>("SELECT COUNT(*) c FROM slots");
    const pkgs = await db.get<{ c: number }>("SELECT COUNT(*) c FROM packages");
    return NextResponse.json({ ok: true, ...info, slot: slots?.c, paket: pkgs?.c });
  } catch (e) {
    const err = e as Error & { cause?: unknown };
    const cause = err.cause instanceof Error ? `${err.cause.name}: ${err.cause.message}` : err.cause ? String(err.cause) : null;
    return NextResponse.json({ ok: false, ...info, error: err.message, cause }, { status: 500 });
  }
}

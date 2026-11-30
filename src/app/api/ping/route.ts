import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
/** Dipanggil tombol "Tetap masuk" agar middleware memperpanjang sesi. */
export function GET() {
  return NextResponse.json({ ok: true });
}

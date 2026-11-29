import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { backupDbTo, exportJson, stamp } from "@/lib/backup";
import { logAudit } from "@/lib/subscription";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const db = getDb();
  const name = `claude-sharing-backup-${stamp()}`;
  logAudit(db, "system", "backup", "backup", `Unduh backup (${req.nextUrl.searchParams.get("format") ?? "db"})`);
  if (req.nextUrl.searchParams.get("format") === "json") {
    return new NextResponse(JSON.stringify({ exported_at: new Date().toISOString(), ...exportJson(db) }, null, 2), {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}.json"` },
    });
  }
  const tmp = path.join(os.tmpdir(), `${name}-${process.pid}.db`);
  backupDbTo(db, tmp);
  const buf = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);
  return new NextResponse(new Uint8Array(buf), {
    headers: { "Content-Type": "application/vnd.sqlite3", "Content-Disposition": `attachment; filename="${name}.db"` },
  });
}

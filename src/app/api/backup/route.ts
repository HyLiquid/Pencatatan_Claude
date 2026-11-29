import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { exportJson, stamp } from "@/lib/backup";
import { logAudit } from "@/lib/subscription";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await getDb();
  await logAudit(db, "system", "backup", "backup", "Unduh backup JSON");
  const data = { exported_at: new Date().toISOString(), ...(await exportJson(db)) };
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="claude-sharing-backup-${stamp()}.json"`,
    },
  });
}

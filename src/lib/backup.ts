import type { DB } from "@/db";

export const BACKUP_TABLES = ["customers", "slots", "packages", "transactions", "subscription_history", "hpp", "operational_expenses", "audit_logs"];

/** Ekspor seluruh data ke objek JSON (untuk arsip/pemulihan). */
export async function exportJson(db: DB) {
  const out: Record<string, unknown[]> = {};
  for (const t of BACKUP_TABLES) out[t] = await db.all(`SELECT * FROM ${t}`);
  return out;
}

export function stamp(d = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const o: Record<string, string> = {};
  for (const x of p) o[x.type] = x.value;
  return `${o.year}${o.month}${o.day}-${o.hour}${o.minute}`;
}

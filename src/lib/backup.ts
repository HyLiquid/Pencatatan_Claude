import fs from "node:fs";
import path from "node:path";
import type { DB } from "@/db";

const TABLES = ["customers", "slots", "packages", "transactions", "subscription_history", "hpp", "operational_expenses", "audit_logs"];

/** Salin database secara konsisten (aman saat aplikasi berjalan) ke file tujuan. */
export function backupDbTo(db: DB, file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.unlinkSync(file);
  db.prepare("VACUUM INTO ?").run(file);
}

export function exportJson(db: DB) {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = db.prepare(`SELECT * FROM ${t}`).all();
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

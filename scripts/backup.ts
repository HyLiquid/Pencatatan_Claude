// Jalankan: npm run backup  (bisa dijadwalkan lewat cron harian)
import path from "node:path";
import fs from "node:fs";
import { getDb } from "../src/db";
import { backupDbTo, stamp } from "../src/lib/backup";

const dir = path.resolve(process.env.BACKUP_DIR || "./data/backups");
const keep = Number(process.env.BACKUP_KEEP || 30);
const file = path.join(dir, `app-${stamp()}.db`);
backupDbTo(getDb(), file);
console.log(`Backup tersimpan: ${file}`);

const old = fs.readdirSync(dir).filter((f) => /^app-\d{8}-\d{4}\.db$/.test(f)).sort().reverse().slice(keep);
for (const f of old) fs.unlinkSync(path.join(dir, f));
if (old.length) console.log(`Menghapus ${old.length} backup lama (menyimpan ${keep} terbaru).`);

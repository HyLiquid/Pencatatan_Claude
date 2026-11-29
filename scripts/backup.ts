// Jalankan: npm run backup  -> menyimpan seluruh data ke data/backups/*.json
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/db";
import { exportJson, stamp } from "../src/lib/backup";

(async () => {
  const dir = path.resolve(process.env.BACKUP_DIR || "./data/backups");
  const keep = Number(process.env.BACKUP_KEEP || 30);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `backup-${stamp()}.json`);
  fs.writeFileSync(file, JSON.stringify(await exportJson(await getDb()), null, 2));
  console.log(`Backup tersimpan: ${file}`);
  const old = fs.readdirSync(dir).filter((f) => /^backup-\d{8}-\d{4}\.json$/.test(f)).sort().reverse().slice(keep);
  for (const f of old) fs.unlinkSync(path.join(dir, f));
})();

import { createClient } from "@libsql/client";
import { it, expect } from "vitest";
import { initDb, SCHEMA } from "@/db";
import { createTransaction, getTransaction } from "@/lib/subscription";

const OLD = SCHEMA.replace("duration_months INTEGER NOT NULL DEFAULT 0 CHECK (duration_months >= 0),\n  duration_days INTEGER NOT NULL DEFAULT 0 CHECK (duration_days >= 0),", "duration_months INTEGER NOT NULL CHECK (duration_months > 0),")
  .replace("duration_months INTEGER NOT NULL DEFAULT 0,\n  duration_days INTEGER NOT NULL DEFAULT 0,", "duration_months INTEGER NOT NULL,");

async function oldDb(withTrx: boolean) {
  const c = createClient({ url: ":memory:" });
  await c.execute("PRAGMA foreign_keys=ON");
  await c.executeMultiple(OLD);
  await c.execute("INSERT INTO packages (name,duration_months,price) VALUES ('1 Bulan',1,100000),('2 Bulan',2,190000),('3 Bulan',3,270000)");
  await c.execute("INSERT INTO slots VALUES (1,'Slot 1','tersedia'),(2,'Slot 2','tersedia'),(3,'Slot 3','tersedia')");
  if (withTrx) {
    await c.execute("INSERT INTO customers (customer_name, created_at) VALUES ('Lama','2026-11-01')");
    await c.execute(`INSERT INTO transactions (transaction_id, customer_id, slot_id, package_id, package_name, duration_months, price, type, purchase_date, purchase_time, paid_at, start_date, end_date, payment_status, subscription_status, created_at, updated_at)
      VALUES ('TRX-1',1,1,1,'1 Bulan',1,100000,'baru','2026-11-01','10:00','2026-11-01 10:00','2026-11-01','2026-11-30','lunas','aktif','x','x')`);
    await c.execute("INSERT INTO subscription_history (customer_id, transaction_id, slot_id, new_start_date, new_end_date, created_at) VALUES (1,'TRX-1',1,'2026-11-01','2026-11-30','x')");
  }
  return c;
}

/** Simulasi migrasi versi sebelumnya yang rusak. */
async function brokenMigration(c: ReturnType<typeof createClient>) {
  await c.execute("ALTER TABLE packages RENAME TO packages_old");
  await c.execute("CREATE TABLE packages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, duration_months INTEGER NOT NULL DEFAULT 0, duration_days INTEGER NOT NULL DEFAULT 0, price INTEGER NOT NULL, is_active INTEGER NOT NULL DEFAULT 1)");
  await c.execute("INSERT INTO packages (id, name, duration_months, duration_days, price, is_active) SELECT id, name, duration_months, 0, price, is_active FROM packages_old");
  // Versi lama gagal di sini bila sudah ada transaksi (FOREIGN KEY), sehingga web error terus.
  const dropped = await c.execute("DROP TABLE packages_old").then(() => true, () => false);
  if (dropped) await c.execute("ALTER TABLE transactions ADD COLUMN duration_days INTEGER NOT NULL DEFAULT 0");
}

for (const [label, withTrx, broken] of [["v2 kosong", false, false], ["v2 berisi", true, false], ["rusak kosong", false, true], ["rusak berisi", true, true]] as const) {
  it(`migrasi ${label}`, async () => {
    const c = await oldDb(withTrx);
    if (broken) await brokenMigration(c);
    const db = await initDb(c);
    await initDb(c); // idempoten
    const trxSql = String((await c.execute("SELECT sql FROM sqlite_master WHERE name='transactions'")).rows[0].sql);
    expect(trxSql).not.toContain("packages_old");
    expect(trxSql).toContain("duration_days");
    expect((await c.execute("SELECT name FROM sqlite_master WHERE name='packages_old'")).rows).toHaveLength(0);
    expect((await c.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
    expect((await c.execute("PRAGMA foreign_keys")).rows[0].foreign_keys).toBe(1);
    const names = (await db.all<{ name: string }>("SELECT name FROM packages ORDER BY id")).map((p) => p.name);
    expect([...names].sort()).toEqual(["1 Bulan", "1 Hari", "1 Minggu", "2 Minggu", "3 Hari"]);
    if (withTrx) expect(await getTransaction(db, "TRX-1")).toMatchObject({ end_date: "2026-11-30", duration_days: 0 });
    const id = await createTransaction(db, { newCustomer: { name: "Baru" }, packageId: 1, purchaseDate: "2026-12-05", purchaseTime: "10:00", paid: true }, "2026-12-05");
    expect((await getTransaction(db, id))!.slot_id).toBeGreaterThan(0);
  });
}

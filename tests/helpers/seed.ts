import type { DB } from "@/db";
import { addDays, addMonths } from "@/lib/time";

/** Generator acak deterministik (mulberry32) agar data uji selalu sama. */
export function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Isi database dengan data realistis: beberapa akun (total `slotsTotal` slot), banyak pelanggan,
 * riwayat transaksi lama, langganan aktif, perpanjangan terjadwal, yang berakhir hari ini,
 * transaksi belum lunas dan dibatalkan. Tidak ada dua pelanggan di slot yang sama pada periode yang sama.
 */
export async function seedRealistic(db: DB, today: string, opts: { seed?: number; customers?: number; capacities?: number[] } = {}) {
  const rand = rng(opts.seed ?? 42);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const capacities = opts.capacities ?? [3, 5, 10, 12];
  await db.run("DELETE FROM slots");
  await db.run("DELETE FROM accounts");
  let slotId = 0;
  const slots: { slot_id: number; account_id: number }[] = [];
  for (const [i, cap] of capacities.entries()) {
    const acc = i + 1;
    await db.run("INSERT INTO accounts (account_id, account_name, capacity, created_at) VALUES (?, ?, ?, '2026-01-01')", acc, `Akun ${cap} User #${acc}`, cap);
    for (let n = 1; n <= cap; n++) {
      slotId++;
      await db.run("INSERT INTO slots (slot_id, account_id, slot_no, slot_name) VALUES (?, ?, ?, ?)", slotId, acc, n, `Slot ${n}`);
      slots.push({ slot_id: slotId, account_id: acc });
    }
  }
  // satu slot nonaktif
  await db.run("UPDATE slots SET is_active=0 WHERE slot_id=?", slots[slots.length - 1].slot_id);

  const nCust = opts.customers ?? 150;
  for (let c = 1; c <= nCust; c++)
    await db.run("INSERT INTO customers (customer_id, customer_name, domicile, created_at) VALUES (?, ?, ?, '2026-01-01')", c, `Pelanggan ${c}`, pick(["Jakarta", "Bandung", null, "Surabaya"]));

  let seq = 0;
  const ins = async (t: {
    customer: number; slot: number | null; account: number | null; start: string | null; end: string | null;
    paid: boolean; cancelled?: boolean; price: number; months: number; days: number;
  }) => {
    seq++;
    const id = `TRX-SEED-${String(seq).padStart(5, "0")}`;
    await db.run(
      `INSERT INTO transactions (transaction_id, customer_id, slot_id, account_id, package_id, package_name, duration_months, duration_days, price, type,
        purchase_date, purchase_time, paid_at, start_date, end_date, payment_status, subscription_status, cancel_reason, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 'baru', ?, '10:00', ?, ?, ?, ?, ?, ?, 'x', 'x')`,
      id, t.customer, t.slot, t.account, t.months ? `${t.months} Bulan` : `${t.days} Hari`, t.months, t.days, t.price,
      t.start ?? today, t.paid ? `${t.start} 10:00` : null, t.start, t.end,
      t.paid ? "lunas" : "belum_lunas",
      t.cancelled ? "dibatalkan" : t.paid ? (t.end! < today ? "berakhir" : "aktif") : "menunggu_pembayaran",
      t.cancelled ? "uji" : null,
    );
    if (t.paid && t.slot)
      await db.run("INSERT INTO subscription_history (customer_id, transaction_id, slot_id, new_start_date, new_end_date, created_at) VALUES (?, ?, ?, ?, ?, 'x')", t.customer, id, t.slot, t.start, t.end);
  };

  // Setiap slot aktif: rantai periode berurutan dari ~10 bulan lalu sampai sekarang/akan datang.
  const activeSlots = slots.slice(0, -1);
  let cust = 0;
  const nextCust = () => (cust = (cust % nCust) + 1);
  for (const s of activeSlots) {
    let cursor = addMonths(today, -10);
    let owner = nextCust();
    while (cursor <= today) {
      const monthly = rand() < 0.6;
      const days = pick([1, 3, 7, 14]);
      const end = monthly ? addMonths(cursor, 1) : addDays(cursor, days);
      await ins({ customer: owner, slot: s.slot_id, account: s.account_id, start: cursor, end, paid: true, price: monthly ? 200000 : days * 15000, months: monthly ? 1 : 0, days: monthly ? 0 : days });
      if (rand() < 0.05) await ins({ customer: owner, slot: s.slot_id, account: s.account_id, start: cursor, end, paid: true, cancelled: true, price: 1, months: 0, days: 1 });
      cursor = end;
      if (rand() < 0.5) owner = nextCust(); // ganti pelanggan atau perpanjang
    }
    // Sebagian: perpanjangan terjadwal oleh pemilik terakhir.
    if (rand() < 0.3) await ins({ customer: owner, slot: s.slot_id, account: s.account_id, start: cursor, end: addMonths(cursor, 1), paid: true, price: 200000, months: 1, days: 0 });
  }
  // Beberapa slot berakhir tepat hari ini.
  for (const s of activeSlots.slice(0, 3)) {
    await db.run("UPDATE transactions SET end_date=? WHERE slot_id=? AND end_date >= ? AND start_date <= ?", today, s.slot_id, today, today);
    await db.run("DELETE FROM transactions WHERE slot_id=? AND start_date > ?", s.slot_id, today);
  }
  // Transaksi lama tanpa slot, dan belum lunas.
  for (let c = 1; c <= nCust; c += 7) await ins({ customer: c, slot: null, account: pick([1, 2, null]), start: "2025-06-01", end: "2025-07-01", paid: true, price: 100000, months: 1, days: 0 });
  for (let c = 3; c <= nCust; c += 11) await ins({ customer: c, slot: null, account: null, start: null, end: null, paid: false, price: 200000, months: 1, days: 0 });

  // HPP & biaya operasional.
  for (let m = 0; m < 10; m++) {
    const period = addMonths(today, -m).slice(0, 7);
    for (const acc of capacities.keys())
      await db.run("INSERT INTO hpp (account_id, account_name, period, amount, payment_date) VALUES (?, ?, ?, ?, ?)", acc + 1, `Akun ${capacities[acc]} User #${acc + 1}`, period, 300000, `${period}-05`);
    await db.run("INSERT INTO operational_expenses (account_id, expense_date, category, amount) VALUES (NULL, ?, 'Internet', 50000)", `${period}-10`);
    await db.run("INSERT INTO operational_expenses (account_id, expense_date, category, amount) VALUES (1, ?, 'Iklan', 25000)", `${period}-12`);
  }
  return { slots: slots.length, customers: nCust, transactions: seq };
}

/** Bungkus DB agar setiap query dihitung, dengan jeda buatan per query (meniru jarak server ↔ Turso). */
export function countingDb(inner: DB, latencyMs = 0, concurrency = 20) {
  const stats = { queries: 0 };
  // Client libSQL mengirim paling banyak `concurrency` request sekaligus (bawaan 20); sisanya antre.
  let running = 0;
  const queue: (() => void)[] = [];
  const delay = async () => {
    if (!latencyMs) return;
    if (running >= concurrency) await new Promise<void>((r) => queue.push(r));
    running++;
    await new Promise((r) => setTimeout(r, latencyMs));
    running--;
    queue.shift()?.();
  };
  const wrap = (d: DB): DB => ({
    async get(sql, ...a) { stats.queries++; await delay(); return d.get(sql, ...a); },
    async all(sql, ...a) { stats.queries++; await delay(); return d.all(sql, ...a); },
    async run(sql, ...a) { stats.queries++; await delay(); return d.run(sql, ...a); },
    tx: (fn) => d.tx((t) => fn(wrap(t))),
  });
  return { db: wrap(inner), stats };
}

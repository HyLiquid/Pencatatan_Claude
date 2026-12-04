import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type DB } from "@/db";
import {
  BusinessError,
  cancelTransaction,
  computePeriod,
  confirmPayment,
  createTransaction,
  deleteTransaction,
  effectiveStatus,
  expiringToday,
  getSlotsOverview,
  getTransaction,
  type Transaction,
} from "@/lib/subscription";
import { financeSummary } from "@/lib/finance";
import { addMonths } from "@/lib/time";
import { resolvePeriod } from "@/lib/period";

let db: DB;
const PKG_1D = 1; // 1 Hari
const PKG_1W = 3; // 1 Minggu Rp80.000
const PKG_1M = 5; // 1 Bulan Rp200.000

function buy(name: string, date: string, opts: { paid?: boolean; pkg?: number; customerId?: number; slotId?: number; price?: number; startDate?: string; endDate?: string } = {}) {
  return createTransaction(
    db,
    {
      customerId: opts.customerId,
      newCustomer: opts.customerId ? null : { name },
      packageId: opts.pkg ?? PKG_1M,
      price: opts.price,
      startDate: opts.startDate,
      endDate: opts.endDate,
      purchaseDate: date,
      purchaseTime: "10:00",
      paid: opts.paid ?? true,
      slotId: opts.slotId,
    },
    date,
  );
}
const trx = async (id: string) => (await getTransaction(db, id))!;

beforeEach(async () => {
  db = await openDb(":memory:", undefined, { adminUsername: "admin", adminPassword: "x" });
});

describe("tanggal", () => {
  it("addMonths clamp akhir bulan", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-15", 2)).toBe("2027-01-15");
  });
  it("periode 1 bulan inklusif", () => {
    expect(computePeriod("2026-12-01", 1)).toEqual({ start: "2026-12-01", end: "2027-01-01" });
    expect(computePeriod("2026-10-31", 1)).toEqual({ start: "2026-10-31", end: "2026-11-30" });
    expect(computePeriod("2026-11-29", 0, 1)).toEqual({ start: "2026-11-29", end: "2026-11-30" });
  });
  it("periode laporan", () => {
    expect(resolvePeriod("mingguan", "2026-11-29")).toMatchObject({ from: "2026-11-23", to: "2026-11-29" });
    expect(resolvePeriod("bulanan", "2026-02-10")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(resolvePeriod("tahunan", "2026-02-10")).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
  });
});

describe("slot & transaksi", () => {
  it("menolak pelanggan keempat saat 3 slot terisi", async () => {
    await buy("A", "2026-11-01");
    await buy("B", "2026-11-01");
    await buy("C", "2026-11-01");
    expect((await getSlotsOverview(db, "2026-11-01")).every((s) => s.status === "terisi")).toBe(true);
    await expect(buy("D", "2026-11-01")).rejects.toThrow(BusinessError);
    expect((await db.get<{ c: number }>("SELECT COUNT(*) c FROM customers"))!.c).toBe(3);
    await expect(buy("E", "2026-11-01", { paid: false })).rejects.toThrow(/masih terisi/);
  });

  it("transaksi belum lunas tidak memakai slot", async () => {
    const id = await buy("A", "2026-11-01", { paid: false });
    const t = await trx(id);
    expect(t.slot_id).toBeNull();
    expect(t.start_date).toBeNull();
    expect(effectiveStatus(t, "2026-11-01")).toBe("menunggu_pembayaran");
    expect((await getSlotsOverview(db, "2026-11-01")).filter((s) => s.status !== "tersedia")).toHaveLength(0);
    await confirmPayment(db, id, { paidDate: "2026-11-05", paidTime: "09:00" }, "2026-11-05");
    expect(await trx(id)).toMatchObject({ slot_id: 1, start_date: "2026-11-05", end_date: "2026-12-05", payment_status: "lunas" });
  });

  it("perpanjangan sebelum habis disambung setelah tanggal akhir (contoh PRD)", async () => {
    const first = await buy("Andi", "2026-10-31");
    expect(await trx(first)).toMatchObject({ start_date: "2026-10-31", end_date: "2026-11-30" });
    const cid = (await trx(first)).customer_id;
    const renew = await buy("", "2026-11-25", { customerId: cid });
    expect(await trx(renew)).toMatchObject({ type: "perpanjangan", slot_id: 1, start_date: "2026-11-30", end_date: "2026-12-30" });
    expect(await trx(first)).toMatchObject({ end_date: "2026-11-30" });
    const hist = await db.get<{ previous_end_date: string }>("SELECT * FROM subscription_history WHERE transaction_id=?", renew);
    expect(hist!.previous_end_date).toBe("2026-11-30");
    expect(await expiringToday(db, "2026-11-30")).toHaveLength(0);
  });

  it("perpanjangan setelah habis dimulai dari tanggal pembayaran", async () => {
    const first = await buy("A", "2026-10-01");
    const cid = (await trx(first)).customer_id;
    const renew = await buy("", "2026-11-10", { customerId: cid });
    expect(await trx(renew)).toMatchObject({ start_date: "2026-11-10", end_date: "2026-12-10", slot_id: 1 });
  });

  it("peringatan pada hari berakhir & slot kosong setelahnya", async () => {
    await buy("A", "2026-10-30"); // s/d 30 Nov
    expect((await expiringToday(db, "2026-11-30")).map((s) => s.customer_name)).toEqual(["A"]);
    expect((await getSlotsOverview(db, "2026-11-30"))[0].status).toBe("akan_berakhir");
    expect((await getSlotsOverview(db, "2026-12-01"))[0].status).toBe("tersedia");
  });

  it("slot berakhir dapat dipakai pelanggan baru", async () => {
    await buy("A", "2026-10-01");
    await buy("B", "2026-10-01");
    await buy("C", "2026-10-01");
    const d = await buy("D", "2026-11-05");
    expect((await trx(d)).slot_id).toBe(1);
  });

  it("tidak boleh memilih slot yang sedang dipakai", async () => {
    await buy("A", "2026-11-01");
    await expect(buy("B", "2026-11-01", { slotId: 1 })).rejects.toThrow(/Slot 1/);
  });

  it("pembatalan membebaskan slot dan riwayat tetap ada", async () => {
    const id = await buy("A", "2026-11-01");
    await cancelTransaction(db, id, "salah input", "2026-11-02");
    expect((await getSlotsOverview(db, "2026-11-02"))[0].status).toBe("tersedia");
    expect((await trx(id)).subscription_status).toBe("dibatalkan");
    const b = await buy("B", "2026-11-02");
    await expect(deleteTransaction(db, b, "2026-11-02")).rejects.toThrow(/tidak boleh dihapus/);
  });
});

describe("keuangan", () => {
  it("HPP tidak bertambah karena perpanjangan & profit dihitung benar", async () => {
    const first = await buy("A", "2026-11-01", { pkg: PKG_1M });
    const cid = (await trx(first)).customer_id;
    await buy("", "2026-11-20", { customerId: cid, pkg: PKG_1W });
    await buy("B", "2026-11-03", { paid: false });
    await db.run("INSERT INTO hpp (account_name, period, amount, payment_date) VALUES ('Akun 1','2026-11',300000,'2026-11-01')");
    await db.run("INSERT INTO operational_expenses (expense_date, category, amount) VALUES ('2026-11-10','Internet',20000)");
    expect(await financeSummary(db, "2026-11-01", "2026-11-30")).toMatchObject({
      income: 280000, hpp: 300000, opex: 20000, profit: -40000, total_transactions: 2, total_customers: 1,
    });
    await expect(
      db.run("INSERT INTO hpp (account_name, period, amount, payment_date) VALUES ('Akun 1','2026-11',300000,'2026-11-02')"),
    ).rejects.toThrow();
  });
});

describe("paket harian, diskon, transaksi lama & import", () => {
  it("paket hari/minggu dan harga diskon", async () => {
    const a = await buy("A", "2026-11-29", { pkg: PKG_1D, price: 15000 });
    expect(await trx(a)).toMatchObject({ start_date: "2026-11-29", end_date: "2026-11-30", price: 15000, package_name: "1 Hari" });
    const b = await buy("B", "2026-11-29", { pkg: PKG_1W });
    expect(await trx(b)).toMatchObject({ end_date: "2026-12-06", price: 80000 });
    const c = await createTransaction(db, { newCustomer: { name: "C" }, durationValue: 5, durationUnit: "hari", price: 60000, purchaseDate: "2026-11-29", purchaseTime: "10:00", paid: true }, "2026-11-29");
    expect(await trx(c)).toMatchObject({ package_name: "5 Hari", end_date: "2026-12-04" });
  });

  it("transaksi lama yang sudah selesai bisa dicatat walau slot penuh", async () => {
    await buy("A", "2026-11-20");
    await buy("B", "2026-11-20");
    await buy("C", "2026-11-20");
    const today = "2026-11-29";
    const old = await createTransaction(
      db,
      { newCustomer: { name: "Lama" }, packageId: PKG_1W, price: 70000, purchaseDate: "2026-10-01", purchaseTime: "00:00", paid: true, startDate: "2026-10-01", endDate: "2026-10-08" },
      today,
    );
    expect(await trx(old)).toMatchObject({ start_date: "2026-10-01", end_date: "2026-10-08", subscription_status: "berakhir" });
    expect(effectiveStatus(await trx(old), today)).toBe("berakhir");
  });

  it("import CSV (titik koma, tanggal dd/mm/yyyy, perpanjangan, error per baris)", async () => {
    const csv = [
      "nama;no_hp;paket;harga;tanggal_mulai;tanggal_berakhir;slot;catatan",
      "Andi;0812;1 Bulan;200.000;01/10/2026;;1;",
      "Andi;;1 Minggu;70000;31/10/2026;;;diskon",
      "Budi;;5 hari;50000;2026-11-02;;2;",
      "Citra;;paket aneh;10000;2026-11-02;;;",
      "Dodi;;1 Hari;20000;2026-10-31;;1;bentrok dengan Andi",
    ].join("\n");
    const { importTransactions } = await import("@/lib/importer");
    const r = await importTransactions(db, csv, "2026-11-29");
    // Semua baris sudah berakhir sebelum "hari ini" -> cukup dicatat, tanpa cek bentrok slot.
    expect(r.imported).toBe(4);
    expect(r.errors.map((e) => e.line)).toEqual([5]);
    const rows = await db.all<{ customer_name: string; type: string; start_date: string; end_date: string; slot_id: number | null; price: number }>(
      "SELECT c.customer_name, t.type, t.start_date, t.end_date, t.slot_id, t.price FROM transactions t JOIN customers c USING(customer_id) ORDER BY t.start_date, c.customer_name",
    );
    expect(rows).toEqual([
      { customer_name: "Andi", type: "baru", start_date: "2026-10-01", end_date: "2026-11-01", slot_id: 1, price: 200000 },
      { customer_name: "Andi", type: "perpanjangan", start_date: "2026-10-31", end_date: "2026-11-07", slot_id: null, price: 70000 },
      { customer_name: "Dodi", type: "baru", start_date: "2026-10-31", end_date: "2026-11-01", slot_id: 1, price: 20000 },
      { customer_name: "Budi", type: "baru", start_date: "2026-11-02", end_date: "2026-11-07", slot_id: 2, price: 50000 },
    ]);
    expect((await getSlotsOverview(db, "2026-11-29")).every((s) => s.status === "tersedia")).toBe(true);
  });
});

describe("migrasi database lama", () => {
  it("paket bulanan lama diganti paket baru & kolom ditambahkan", async () => {
    const { createClient } = await import("@libsql/client");
    const { initDb } = await import("@/db");
    const client = createClient({ url: ":memory:" });
    await client.executeMultiple(`
      CREATE TABLE packages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, duration_months INTEGER NOT NULL CHECK (duration_months > 0), price INTEGER NOT NULL CHECK (price >= 0), is_active INTEGER NOT NULL DEFAULT 1);
      INSERT INTO packages (name, duration_months, price) VALUES ('1 Bulan',1,100000),('2 Bulan',2,190000),('3 Bulan',3,270000);
      CREATE TABLE transactions (transaction_id TEXT PRIMARY KEY, customer_id INTEGER NOT NULL, slot_id INTEGER, package_id INTEGER, package_name TEXT NOT NULL, duration_months INTEGER NOT NULL, price INTEGER NOT NULL, type TEXT NOT NULL, purchase_date TEXT NOT NULL, purchase_time TEXT NOT NULL, paid_at TEXT, start_date TEXT, end_date TEXT, payment_status TEXT NOT NULL, subscription_status TEXT NOT NULL, cancel_reason TEXT, notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    `);
    const m = await initDb(client);
    const names = (await m.all<{ name: string }>("SELECT name FROM packages ORDER BY id")).map((p) => p.name);
    expect(names).toEqual(["1 Hari", "3 Hari", "1 Minggu", "2 Minggu", "1 Bulan"]);
    const id = await createTransaction(m, { newCustomer: { name: "X" }, packageId: 1, purchaseDate: "2026-11-29", purchaseTime: "10:00", paid: true }, "2026-11-29");
    expect((await getTransaction(m, id))!.end_date).toBe("2026-11-30");
  });
});

describe("slot kosong saat langganan berakhir", () => {
  it("pelanggan baru bisa masuk di hari berakhirnya pelanggan lama", async () => {
    await buy("A", "2026-11-28", { pkg: PKG_1D }); // 28 -> 29 Nov
    await buy("B", "2026-11-28", { pkg: PKG_1W });
    await buy("C", "2026-11-28", { pkg: PKG_1W });
    expect((await getSlotsOverview(db, "2026-11-29")).map((s) => s.status)).toEqual(["akan_berakhir", "terisi", "terisi"]);
    const d = await buy("D", "2026-11-29", { pkg: PKG_1D });
    expect((await trx(d)).slot_id).toBe(1);
    const ov = await getSlotsOverview(db, "2026-11-29");
    expect(ov[0]).toMatchObject({ status: "terisi", customer_name: "D" });
    await expect(buy("E", "2026-11-29")).rejects.toThrow(/3\/3/);
  });

  it("akhiri sekarang langsung mengosongkan slot", async () => {
    const { endSubscriptionNow } = await import("@/lib/subscription");
    const a = await buy("A", "2026-11-20");
    await buy("B", "2026-11-20");
    await buy("C", "2026-11-20");
    await expect(buy("D", "2026-11-29")).rejects.toThrow(/3\/3/);
    await endSubscriptionNow(db, a, "2026-11-29");
    expect(await trx(a)).toMatchObject({ end_date: "2026-11-29", price: 200000 });
    const d = await buy("D", "2026-11-29");
    expect((await trx(d)).slot_id).toBe(1);
  });
});

describe("transaksi lama tidak memakan slot", () => {
  it("bisa import transaksi lama walau 3 slot sedang penuh, lalu tetap penuh oleh pelanggan aktif saja", async () => {
    const today = "2026-11-30";
    for (const n of ["A", "B", "C"]) await buy(n, today);
    const { importTransactions } = await import("@/lib/importer");
    const r = await importTransactions(
      db,
      "nama,no_hp,paket,harga,tanggal_mulai,tanggal_berakhir,slot,catatan\nJavier,,1 hari,20000,24/11/2026,25/11/2026,,\nAPRIALDI,,3 hari,45000,25/11/2026,28/11/2026,,",
      today,
    );
    expect(r).toEqual({ imported: 2, errors: [] });
    const jav = await db.get<Transaction>("SELECT t.* FROM transactions t JOIN customers c USING(customer_id) WHERE c.customer_name='Javier'");
    expect(jav).toMatchObject({ slot_id: null, start_date: "2026-11-24", end_date: "2026-11-25", subscription_status: "berakhir" });
    expect((await getSlotsOverview(db, today)).map((s) => s.customer_name)).toEqual(["A", "B", "C"]);
  });

  it("pelanggan aktif lalu input transaksi lamanya: tidak menggeser slot / periode aktif", async () => {
    const today = "2026-11-30";
    const now = await buy("Rina", today, { pkg: PKG_1W }); // 30 Nov -> 7 Des, Slot 1
    const cid = (await trx(now)).customer_id;
    const old = await createTransaction(
      db,
      { customerId: cid, durationValue: 3, durationUnit: "hari", price: 45000, purchaseDate: "2026-11-01", purchaseTime: "00:00", paid: true, startDate: "2026-11-01" },
      today,
    );
    expect(await trx(old)).toMatchObject({ start_date: "2026-11-01", end_date: "2026-11-04", slot_id: null, type: "baru" });
    expect(await trx(now)).toMatchObject({ start_date: "2026-11-30", end_date: "2026-12-07", slot_id: 1, type: "perpanjangan" });
    // form biasa dengan tanggal beli lama (tanpa centang transaksi lama) juga tidak memakai slot
    const old2 = await createTransaction(
      db,
      { newCustomer: { name: "Lama" }, durationValue: 1, durationUnit: "hari", price: 20000, purchaseDate: "2026-11-10", purchaseTime: "10:00", paid: true },
      today,
    );
    expect(await trx(old2)).toMatchObject({ start_date: "2026-11-10", end_date: "2026-11-11", slot_id: null });
  });

  it("slot otomatis kosong pada tanggal berakhir", async () => {
    await buy("A", "2026-11-30", { pkg: PKG_1D }); // berakhir 1 Des
    expect((await getSlotsOverview(db, "2026-11-30"))[0].status).toBe("terisi");
    expect((await getSlotsOverview(db, "2026-12-01"))[0].status).toBe("akan_berakhir");
    expect(await (await import("@/lib/subscription")).availableSlotIds(db, "2026-12-01")).toEqual([1, 2, 3]);
    expect((await getSlotsOverview(db, "2026-12-02"))[0].status).toBe("tersedia");
  });
});

describe("multi akun (3 user & 5 user)", () => {
  it("tambah akun 5 user, slot terpisah, laporan per akun & gabungan", async () => {
    const { createAccount, listSlots, availableSlotIds, updateAccount } = await import("@/lib/subscription");
    const { financeSummary, financeByAccount } = await import("@/lib/finance");
    const a5 = await createAccount(db, "Akun 5 User", 5);
    expect((await listSlots(db)).map((s) => s.label)).toEqual([
      "Akun 3 User · Slot 1", "Akun 3 User · Slot 2", "Akun 3 User · Slot 3",
      "Akun 5 User · Slot 1", "Akun 5 User · Slot 2", "Akun 5 User · Slot 3", "Akun 5 User · Slot 4", "Akun 5 User · Slot 5",
    ]);
    await expect(createAccount(db, "akun 5 user", 5)).rejects.toThrow(/sudah ada/);
    const today = "2026-11-22";
    // isi penuh akun 3 user lalu pelanggan berikutnya otomatis ke akun 5 user
    for (const n of ["A", "B", "C"]) await createTransaction(db, { newCustomer: { name: n }, durationValue: 1, durationUnit: "bulan", price: 200000, purchaseDate: today, purchaseTime: "10:00", paid: true, accountId: 1 }, today);
    await expect(
      createTransaction(db, { newCustomer: { name: "X" }, durationValue: 1, durationUnit: "bulan", price: 1, purchaseDate: today, purchaseTime: "10:00", paid: true, accountId: 1 }, today),
    ).rejects.toThrow(/Akun 3 User masih terisi/);
    const d = await createTransaction(db, { newCustomer: { name: "D" }, durationValue: 1, durationUnit: "minggu", price: 80000, purchaseDate: today, purchaseTime: "10:00", paid: true }, today);
    expect(await getTransaction(db, d)).toMatchObject({ account_id: a5, slot_id: 4 });
    const e = await createTransaction(db, { newCustomer: { name: "E" }, durationValue: 3, durationUnit: "hari", price: 45000, purchaseDate: "2026-12-01", purchaseTime: "10:00", paid: true, accountId: a5 }, "2026-12-01");
    expect((await getTransaction(db, e))!.account_id).toBe(a5);
    expect(await availableSlotIds(db, today, 1)).toEqual([]);
    expect((await availableSlotIds(db, today, a5)).length).toBe(4);
    // perpanjangan tetap di akun & slot yang sama
    const cidA = (await getTransaction(db, (await db.get<{ transaction_id: string }>("SELECT t.transaction_id FROM transactions t JOIN customers c USING(customer_id) WHERE c.customer_name='A'"))!.transaction_id))!.customer_id;
    const ren = await createTransaction(db, { customerId: cidA, durationValue: 1, durationUnit: "bulan", price: 200000, purchaseDate: "2026-12-10", purchaseTime: "10:00", paid: true }, "2026-12-10");
    expect(await getTransaction(db, ren)).toMatchObject({ account_id: 1, slot_id: 1, start_date: "2026-12-22" });
    // HPP & biaya per akun
    await db.run("INSERT INTO hpp (account_id, account_name, period, amount, payment_date) VALUES (1,'Akun 3 User','2026-11',300000,'2026-11-22'), (?, 'Akun 5 User','2026-11',350000,'2026-11-23')", a5);
    await db.run("INSERT INTO operational_expenses (expense_date, category, amount, account_id) VALUES ('2026-11-25','Internet',10000,NULL), ('2026-11-25','Iklan',5000,?)", a5);
    const from = "2026-11-22", to = "2026-12-22";
    expect(await financeSummary(db, from, to, 1)).toMatchObject({ income: 800000, hpp: 300000, opex: 0, profit: 500000, total_transactions: 4 });
    expect(await financeSummary(db, from, to, a5)).toMatchObject({ income: 125000, hpp: 350000, opex: 5000, profit: -230000, total_transactions: 2 });
    expect(await financeSummary(db, from, to)).toMatchObject({ income: 925000, hpp: 650000, opex: 15000, profit: 260000, total_transactions: 6 });
    const by = await financeByAccount(db, from, to);
    expect(by.rows.map((r) => [r.account_name, r.profit])).toEqual([["Akun 3 User", 500000], ["Akun 5 User", -230000], ["Umum / tanpa akun", -10000]]);
    // ubah kapasitas: kurangi slot hanya yang kosong
    await updateAccount(db, a5, "Akun 5 User", 3, "2026-12-02");
    expect((await listSlots(db, a5)).length).toBe(3);
    await expect(updateAccount(db, 1, "Akun 3 User", 1, today)).rejects.toThrow(/masih dipakai/);
    await updateAccount(db, a5, "Akun 5 User", 6, "2026-12-02");
    expect((await listSlots(db, a5)).map((s) => s.slot_no)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("import dengan kolom akun", async () => {
    const { createAccount } = await import("@/lib/subscription");
    const { importTransactions } = await import("@/lib/importer");
    const a5 = await createAccount(db, "Akun 5 User", 5);
    const r = await importTransactions(
      db,
      "nama,akun,paket,harga,tanggal_mulai,slot\nRani,5,1 minggu,80000,22/11/2026,2\nSoni,Akun 3 User,3 hari,45000,20/11/2026,\nTono,9,1 hari,20000,20/11/2026,\nUdin,3,1 hari,20000,20/11/2026,7",
      "2026-11-23",
    );
    expect(r.imported).toBe(2);
    expect(r.errors.map((e) => e.line)).toEqual([4, 5]);
    const rani = await db.get<{ account_id: number; slot_id: number }>("SELECT t.account_id, t.slot_id FROM transactions t JOIN customers c USING(customer_id) WHERE c.customer_name='Rani'");
    expect(rani).toEqual({ account_id: a5, slot_id: 5 });
    const soni = await db.get<{ account_id: number; slot_id: number | null }>("SELECT t.account_id, t.slot_id FROM transactions t JOIN customers c USING(customer_id) WHERE c.customer_name='Soni'");
    expect(soni).toEqual({ account_id: 1, slot_id: null });
  });
});

describe("keamanan login", () => {
  it("kunci setelah 5 kali gagal, per username dan per IP; waktu cek sama", async () => {
    const g = await import("@/lib/login-guard");
    expect(await g.checkPassword(db, "admin", "x")).toBe("admin");
    expect(await g.checkPassword(db, "admin", "salah")).toBeNull();
    expect(await g.checkPassword(db, "tidakada", "x")).toBeNull();
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) await g.recordFailure(db, "admin", "1.1.1.1", t0 + i);
    expect(await g.lockedFor(db, "admin", "1.1.1.1", t0 + 10)).toBe(0);
    await g.recordFailure(db, "admin", "1.1.1.1", t0 + 20);
    expect(await g.lockedFor(db, "admin", "9.9.9.9", t0 + 30)).toBeGreaterThan(0); // username terkunci dari IP mana pun
    expect(await g.lockedFor(db, "lain", "1.1.1.1", t0 + 30)).toBeGreaterThan(0); // IP terkunci untuk username lain
    expect(await g.lockedFor(db, "admin", "9.9.9.9", t0 + 20 + g.LOCK_MS + 1)).toBe(0); // terbuka lagi setelah 15 menit
    await g.clearFailures(db, "admin", "1.1.1.1");
    expect(await g.lockedFor(db, "admin", "1.1.1.1", t0 + 40)).toBe(0);
    // kegagalan lama di luar jendela 15 menit tidak dihitung
    await g.recordFailure(db, "x", "2.2.2.2", t0);
    for (let i = 0; i < 4; i++) await g.recordFailure(db, "x", "2.2.2.2", t0 + g.WINDOW_MS + 1 + i);
    expect(await g.lockedFor(db, "x", "2.2.2.2", t0 + g.WINDOW_MS + 10)).toBe(0);
  });

  it("password lemah terdeteksi", async () => {
    const { isWeakPassword } = await import("@/lib/login-guard");
    expect(isWeakPassword("admin123")).toBe(true);
    expect(isWeakPassword("pendek")).toBe(true);
    expect(isWeakPassword("Kuat-Sekali-2026")).toBe(false);
  });

  it("produksi tanpa AUTH_SECRET kuat menolak membuat sesi; tidak ada password bawaan", async () => {
    const s = await import("@/lib/session");
    const old = { ...process.env };
    try {
      process.env.VERCEL = "1";
      delete process.env.AUTH_SECRET;
      expect(s.authSecretProblem()).toMatch(/belum diisi/);
      await expect(s.signSession("admin")).rejects.toThrow(/AUTH_SECRET/);
      expect(await s.readSession("apa.saja.token")).toBeNull();
      process.env.AUTH_SECRET = "pendek";
      expect(s.authSecretProblem()).toMatch(/terlalu pendek/);
      process.env.AUTH_SECRET = "x".repeat(40);
      expect(s.authSecretProblem()).toBeNull();
      const tok = await s.signSession("admin");
      expect(await s.verifySession(tok)).toBe("admin");
      process.env.AUTH_SECRET = "y".repeat(40);
      expect(await s.verifySession(tok)).toBeNull(); // token lama tidak berlaku dengan kunci lain
      // tanpa ADMIN_PASSWORD di produksi: tidak ada akun dengan password bawaan
      const { openDb } = await import("@/db");
      const fresh = await openDb(":memory:", undefined, { adminUsername: "admin", adminPassword: undefined });
      expect(await fresh.get("SELECT 1 FROM users")).toBeUndefined();
    } finally {
      process.env = old;
    }
  });
});

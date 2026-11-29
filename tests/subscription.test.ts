import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { initDb, type DB } from "@/db";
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
} from "@/lib/subscription";
import { financeSummary } from "@/lib/finance";
import { addMonths } from "@/lib/time";
import { resolvePeriod } from "@/lib/period";

let db: DB;
const PKG_1M = 1;
const PKG_3M = 3;

function buy(name: string, date: string, opts: { paid?: boolean; pkg?: number; customerId?: number; slotId?: number } = {}) {
  return createTransaction(
    db,
    {
      customerId: opts.customerId,
      newCustomer: opts.customerId ? null : { name },
      packageId: opts.pkg ?? PKG_1M,
      purchaseDate: date,
      purchaseTime: "10:00",
      paid: opts.paid ?? true,
      slotId: opts.slotId,
    },
    date,
  );
}

beforeEach(() => {
  db = new Database(":memory:");
  initDb(db, { adminUsername: "admin", adminPassword: "x" });
});

describe("tanggal", () => {
  it("addMonths clamp akhir bulan", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-15", 2)).toBe("2027-01-15");
  });
  it("periode 1 bulan inklusif", () => {
    expect(computePeriod("2026-12-01", 1)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    expect(computePeriod("2026-11-01", 1)).toEqual({ start: "2026-11-01", end: "2026-11-30" });
  });
  it("periode laporan", () => {
    expect(resolvePeriod("mingguan", "2026-11-29")).toMatchObject({ from: "2026-11-23", to: "2026-11-29" });
    expect(resolvePeriod("bulanan", "2026-02-10")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(resolvePeriod("tahunan", "2026-02-10")).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
  });
});

describe("slot & transaksi", () => {
  it("menolak pelanggan keempat saat 3 slot terisi", () => {
    buy("A", "2026-11-01");
    buy("B", "2026-11-01");
    buy("C", "2026-11-01");
    expect(getSlotsOverview(db, "2026-11-01").every((s) => s.status === "terisi")).toBe(true);
    expect(() => buy("D", "2026-11-01")).toThrow(BusinessError);
    // pelanggan D tidak tersimpan karena transaksi ditolak (rollback)
    expect((db.prepare("SELECT COUNT(*) c FROM customers").get() as { c: number }).c).toBe(3);
    // belum lunas pun ditolak saat penuh
    expect(() => buy("E", "2026-11-01", { paid: false })).toThrow(/3\/3/);
  });

  it("transaksi belum lunas tidak memakai slot", () => {
    const id = buy("A", "2026-11-01", { paid: false });
    const t = getTransaction(db, id)!;
    expect(t.slot_id).toBeNull();
    expect(t.start_date).toBeNull();
    expect(effectiveStatus(t, "2026-11-01")).toBe("menunggu_pembayaran");
    expect(getSlotsOverview(db, "2026-11-01").filter((s) => s.status !== "tersedia")).toHaveLength(0);
    // setelah lunas, masa berlaku dimulai dari tanggal konfirmasi pembayaran
    confirmPayment(db, id, { paidDate: "2026-11-05", paidTime: "09:00" }, "2026-11-05");
    const p = getTransaction(db, id)!;
    expect(p).toMatchObject({ slot_id: 1, start_date: "2026-11-05", end_date: "2026-12-04", payment_status: "lunas" });
  });

  it("perpanjangan sebelum habis disambung setelah tanggal akhir (contoh PRD)", () => {
    const first = buy("Andi", "2026-10-31"); // 31 Okt – 30 Nov 2026
    expect(getTransaction(db, first)).toMatchObject({ start_date: "2026-10-31", end_date: "2026-11-30" });
    const cid = getTransaction(db, first)!.customer_id;
    const renew = buy("", "2026-11-25", { customerId: cid });
    const r = getTransaction(db, renew)!;
    expect(r).toMatchObject({ type: "perpanjangan", slot_id: 1, start_date: "2026-12-01", end_date: "2026-12-31" });
    // periode lama tetap ada
    expect(getTransaction(db, first)).toMatchObject({ end_date: "2026-11-30" });
    const hist = db.prepare("SELECT * FROM subscription_history WHERE transaction_id=?").get(renew) as {
      previous_end_date: string;
    };
    expect(hist.previous_end_date).toBe("2026-11-30");
    // 30 Nov: tidak dianggap 'akan berakhir' karena ada perpanjangan
    expect(expiringToday(db, "2026-11-30")).toHaveLength(0);
  });

  it("perpanjangan setelah habis dimulai dari tanggal pembayaran", () => {
    const first = buy("A", "2026-10-01"); // s/d 31 Okt
    const cid = getTransaction(db, first)!.customer_id;
    const renew = buy("", "2026-11-10", { customerId: cid });
    expect(getTransaction(db, renew)).toMatchObject({ start_date: "2026-11-10", end_date: "2026-12-09", slot_id: 1 });
  });

  it("peringatan pada hari berakhir & slot kosong setelahnya", () => {
    buy("A", "2026-11-01"); // s/d 30 Nov
    expect(expiringToday(db, "2026-11-30").map((s) => s.customer_name)).toEqual(["A"]);
    expect(getSlotsOverview(db, "2026-11-30")[0].status).toBe("akan_berakhir");
    expect(getSlotsOverview(db, "2026-12-01")[0].status).toBe("tersedia");
  });

  it("slot berakhir dapat dipakai pelanggan baru", () => {
    buy("A", "2026-10-01");
    buy("B", "2026-10-01");
    buy("C", "2026-10-01");
    const d = buy("D", "2026-11-05");
    expect(getTransaction(db, d)!.slot_id).toBe(1);
  });

  it("tidak boleh memilih slot yang sedang dipakai", () => {
    buy("A", "2026-11-01");
    expect(() => buy("B", "2026-11-01", { slotId: 1 })).toThrow(/Slot 1/);
  });

  it("pembatalan membebaskan slot dan riwayat tetap ada", () => {
    const id = buy("A", "2026-11-01");
    cancelTransaction(db, id, "salah input", "2026-11-02");
    expect(getSlotsOverview(db, "2026-11-02")[0].status).toBe("tersedia");
    expect(getTransaction(db, id)!.subscription_status).toBe("dibatalkan");
    expect(() => deleteTransaction(db, buy("B", "2026-11-02"), "2026-11-02")).toThrow(/tidak boleh dihapus/);
  });
});

describe("keuangan", () => {
  it("HPP tidak bertambah karena perpanjangan & profit dihitung benar", () => {
    const first = buy("A", "2026-11-01", { pkg: PKG_1M }); // 100.000
    const cid = getTransaction(db, first)!.customer_id;
    buy("", "2026-11-20", { customerId: cid, pkg: PKG_3M }); // 270.000
    buy("B", "2026-11-03", { paid: false }); // belum lunas, tidak dihitung
    db.prepare("INSERT INTO hpp (account_name, period, amount, payment_date) VALUES ('Akun 1','2026-11',300000,'2026-11-01')").run();
    db.prepare("INSERT INTO operational_expenses (expense_date, category, amount) VALUES ('2026-11-10','Internet',20000)").run();
    const s = financeSummary(db, "2026-11-01", "2026-11-30");
    expect(s).toMatchObject({ income: 370000, hpp: 300000, opex: 20000, profit: 50000, total_transactions: 2, total_customers: 1 });
    expect(() =>
      db.prepare("INSERT INTO hpp (account_name, period, amount, payment_date) VALUES ('Akun 1','2026-11',300000,'2026-11-02')").run(),
    ).toThrow();
  });
});

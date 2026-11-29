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
    expect(computePeriod("2026-12-01", 1)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    expect(computePeriod("2026-10-31", 1)).toEqual({ start: "2026-10-31", end: "2026-11-30" });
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
    await expect(buy("E", "2026-11-01", { paid: false })).rejects.toThrow(/3\/3/);
  });

  it("transaksi belum lunas tidak memakai slot", async () => {
    const id = await buy("A", "2026-11-01", { paid: false });
    const t = await trx(id);
    expect(t.slot_id).toBeNull();
    expect(t.start_date).toBeNull();
    expect(effectiveStatus(t, "2026-11-01")).toBe("menunggu_pembayaran");
    expect((await getSlotsOverview(db, "2026-11-01")).filter((s) => s.status !== "tersedia")).toHaveLength(0);
    await confirmPayment(db, id, { paidDate: "2026-11-05", paidTime: "09:00" }, "2026-11-05");
    expect(await trx(id)).toMatchObject({ slot_id: 1, start_date: "2026-11-05", end_date: "2026-12-04", payment_status: "lunas" });
  });

  it("perpanjangan sebelum habis disambung setelah tanggal akhir (contoh PRD)", async () => {
    const first = await buy("Andi", "2026-10-31");
    expect(await trx(first)).toMatchObject({ start_date: "2026-10-31", end_date: "2026-11-30" });
    const cid = (await trx(first)).customer_id;
    const renew = await buy("", "2026-11-25", { customerId: cid });
    expect(await trx(renew)).toMatchObject({ type: "perpanjangan", slot_id: 1, start_date: "2026-12-01", end_date: "2026-12-31" });
    expect(await trx(first)).toMatchObject({ end_date: "2026-11-30" });
    const hist = await db.get<{ previous_end_date: string }>("SELECT * FROM subscription_history WHERE transaction_id=?", renew);
    expect(hist!.previous_end_date).toBe("2026-11-30");
    expect(await expiringToday(db, "2026-11-30")).toHaveLength(0);
  });

  it("perpanjangan setelah habis dimulai dari tanggal pembayaran", async () => {
    const first = await buy("A", "2026-10-01");
    const cid = (await trx(first)).customer_id;
    const renew = await buy("", "2026-11-10", { customerId: cid });
    expect(await trx(renew)).toMatchObject({ start_date: "2026-11-10", end_date: "2026-12-09", slot_id: 1 });
  });

  it("peringatan pada hari berakhir & slot kosong setelahnya", async () => {
    await buy("A", "2026-11-01");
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
    await buy("", "2026-11-20", { customerId: cid, pkg: PKG_3M });
    await buy("B", "2026-11-03", { paid: false });
    await db.run("INSERT INTO hpp (account_name, period, amount, payment_date) VALUES ('Akun 1','2026-11',300000,'2026-11-01')");
    await db.run("INSERT INTO operational_expenses (expense_date, category, amount) VALUES ('2026-11-10','Internet',20000)");
    expect(await financeSummary(db, "2026-11-01", "2026-11-30")).toMatchObject({
      income: 370000, hpp: 300000, opex: 20000, profit: 50000, total_transactions: 2, total_customers: 1,
    });
    await expect(
      db.run("INSERT INTO hpp (account_name, period, amount, payment_date) VALUES ('Akun 1','2026-11',300000,'2026-11-02')"),
    ).rejects.toThrow();
  });
});

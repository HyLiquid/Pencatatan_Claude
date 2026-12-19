import { beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "@/db";
import { countingDb, seedRealistic } from "./helpers/seed";
import * as legacy from "./helpers/legacy-subscription";
import * as legacyFin from "./helpers/legacy-finance";
import * as sub from "@/lib/subscription";
import * as fin from "@/lib/finance";

const TODAY = "2026-12-19";
let base: DB;

beforeAll(async () => {
  base = await openDb(":memory:");
  const info = await seedRealistic(base, TODAY);
  console.log("data uji:", info);
});

async function measure(label: string, fn: (db: DB) => Promise<unknown>, latencyMs = 20) {
  const { db, stats } = countingDb(base, latencyMs);
  const t0 = performance.now();
  await fn(db);
  const ms = Math.round(performance.now() - t0);
  console.log(`${label.padEnd(40)} ${String(stats.queries).padStart(5)} query  ${String(ms).padStart(6)} ms (jeda ${latencyMs} ms/query)`);
  return { queries: stats.queries, ms };
}

describe("hasil sama dengan versi lama", () => {
  it("getSlotsOverview", async () => {
    for (const day of [TODAY, "2026-12-01", "2026-12-25", "2027-01-30", "2026-03-01"])
      expect(await sub.getSlotsOverview(base, day)).toEqual(await legacy.getSlotsOverview(base, day));
  });
  it("listCustomers", async () => {
    for (const day of [TODAY, "2026-12-01", "2027-01-30"])
      expect(await sub.listCustomers(base, day)).toEqual(await legacy.listCustomers(base, day));
  });
  it("financeSummary / financeByAccount / reportDetail", async () => {
    for (const [from, to] of [["2026-12-01", "2026-12-31"], ["2026-01-01", "2026-12-31"], ["2026-11-22", "2026-12-22"], [TODAY, TODAY]]) {
      for (const acc of [null, 1, 2, 4]) {
        expect(await fin.financeSummary(base, from, to, acc)).toEqual(await legacyFin.financeSummary(base, from, to, acc));
        expect(await fin.reportDetail(base, from, to, acc)).toEqual(await legacyFin.reportDetail(base, from, to, acc));
      }
      expect(await fin.financeByAccount(base, from, to)).toEqual(await legacyFin.financeByAccount(base, from, to));
    }
  });
});

describe("jumlah query", () => {
  it("dibandingkan versi lama", async () => {
    const rows: [string, (db: DB) => Promise<unknown>, (db: DB) => Promise<unknown>][] = [
      ["getSlotsOverview", (d) => legacy.getSlotsOverview(d, TODAY), (d) => sub.getSlotsOverview(d, TODAY)],
      ["syncStatuses", (d) => legacy.syncStatuses(d, TODAY), (d) => sub.syncStatuses(d, TODAY)],
      ["listCustomers", (d) => legacy.listCustomers(d, TODAY), (d) => sub.listCustomers(d, TODAY)],
      ["financeByAccount", (d) => legacyFin.financeByAccount(d, "2026-12-01", "2026-12-31"), (d) => fin.financeByAccount(d, "2026-12-01", "2026-12-31")],
    ];
    for (const [name, oldFn, newFn] of rows) {
      const o = await measure(`LAMA ${name}`, oldFn);
      const n = await measure(`BARU ${name}`, newFn);
      expect(n.queries).toBeLessThanOrEqual(o.queries);
    }
  });
});

/**
 * Simulasi satu permintaan halaman utuh (layout + halaman), meniru urutan await di kode.
 * Versi lama: layout menyinkronkan status lalu menghitung slot; halaman menghitung slot lagi berkali-kali, berurutan.
 * Versi baru: data slot dihitung sekali per permintaan dan dipakai bersama; query halaman berjalan paralel;
 * sinkronisasi status dijalankan setelah respons terkirim (tidak dihitung di sini).
 */
describe("satu permintaan halaman (layout + halaman)", async () => {
  const { listTransactions, slotOptions, countPending } = await import("@/lib/queries");
  const month = { from: "2026-12-01", to: "2026-12-31" };
  const oldLayout = async (d: DB) => {
    await legacy.syncStatuses(d, TODAY);
    await legacy.expiringToday(d, TODAY);
  };
  const pages: [string, (d: DB) => Promise<unknown>, (d: DB) => Promise<unknown>][] = [
    [
      "Dashboard",
      (d) => Promise.all([oldLayout(d), (async () => {
        await legacy.getSlotsOverview(d, TODAY);
        await legacyFin.financeSummary(d, month.from, month.to);
        await countPending(d);
        await listTransactions(d, { limit: 6 }, TODAY);
        await legacy.expiringToday(d, TODAY);
        await legacyFin.totalIncomeAllTime(d);
        await legacy.listAccounts(d);
        await legacy.getSlotsOverview(d, TODAY); // slotOptions
      })()]),
      async (d) => {
        const ov = sub.getSlotsOverview(d, TODAY); // dibagi layout & halaman (React cache)
        await Promise.all([ov, (async () => {
          const [slots] = await Promise.all([ov, fin.financeSummary(d, month.from, month.to), countPending(d), listTransactions(d, { limit: 6 }, TODAY), fin.totalIncomeAllTime(d)]);
          await slotOptions(d, TODAY, slots);
        })()]);
      },
    ],
    [
      "Pelanggan",
      (d) => Promise.all([oldLayout(d), (async () => { await legacy.listCustomers(d, TODAY); await legacy.expiringToday(d, TODAY); })()]),
      async (d) => { const ov = sub.getSlotsOverview(d, TODAY); await Promise.all([ov, sub.listCustomers(d, TODAY)]); },
    ],
    [
      "Detail pelanggan",
      (d) => Promise.all([oldLayout(d), (async () => {
        await legacy.listCustomers(d, TODAY);
        await listTransactions(d, { customerId: 5 }, TODAY);
        await d.all("SELECT * FROM subscription_history WHERE customer_id=?", 5);
        await d.all("SELECT * FROM audit_logs LIMIT 30");
        await legacy.listAccounts(d);
        await legacy.getSlotsOverview(d, TODAY);
      })()]),
      async (d) => {
        const ov = sub.getSlotsOverview(d, TODAY);
        const [, , , , slots] = await Promise.all([
          sub.listCustomers(d, TODAY, 5), listTransactions(d, { customerId: 5 }, TODAY),
          d.all("SELECT * FROM subscription_history WHERE customer_id=?", 5), d.all("SELECT * FROM audit_logs LIMIT 30"), ov,
        ]);
        await slotOptions(d, TODAY, slots);
      },
    ],
  ];
  for (const [name, oldFn, newFn] of pages)
    it(name, async () => {
      const o = await measure(`LAMA halaman ${name}`, oldFn);
      const n = await measure(`BARU halaman ${name}`, newFn);
      expect(n.queries).toBeLessThan(o.queries);
      expect(n.ms).toBeLessThan(o.ms);
    });
});

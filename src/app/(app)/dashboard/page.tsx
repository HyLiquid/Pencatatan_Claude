import Link from "next/link";
import { getDb } from "@/db";
import { financeSummary, totalIncomeAllTime } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { listTransactions, slotOptions } from "@/lib/queries";
import { expiringToday, getSlotsOverview } from "@/lib/subscription";
import { formatRupiah, todayJakarta } from "@/lib/time";
import { ExpiryAlert, PageHeader, StatCard } from "@/components/ui";
import { SlotCards } from "@/components/slots";
import { TransactionTable } from "@/components/transactions";

export default async function DashboardPage() {
  const db = await getDb();
  const today = todayJakarta();
  const slots = (await getSlotsOverview(db, today));
  const total = slots.length;
  const filled = slots.filter((s) => s.status === "terisi").length;
  const perAccount = [...new Map(slots.map((s) => [s.account_id, s.account_name])).entries()].map(([id, name]) => {
    const mine = slots.filter((s) => s.account_id === id);
    return `${name}: ${mine.filter((s) => s.status === "terisi").length}/${mine.length}`;
  });
  const endingToday = slots.filter((s) => s.status === "akan_berakhir").length;
  const month = resolvePeriod("bulanan", today);
  const fin = (await financeSummary(db, month.from, month.to));
  const pending = await db.get("SELECT COUNT(*) c FROM transactions WHERE payment_status='belum_lunas' AND subscription_status!='dibatalkan'") as { c: number };
  const recent = (await listTransactions(db, { limit: 6 }, today));

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Ringkasan kondisi usaha Claude Sharing"
        actions={
          <Link href="/transaksi?baru=1" className="btn-primary">
            + Transaksi baru
          </Link>
        }
      />
      <div className="space-y-6">
        <ExpiryAlert items={(await expiringToday(db, today))} />

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Total Slot" value={total} hint={`${perAccount.length} akun Claude`} />
          <StatCard label="Slot Terisi" value={filled} tone={total > 0 && filled === total ? "warn" : "default"} hint={perAccount.join(" · ")} />
          <StatCard label="Slot Tersedia" value={total - filled} tone="good" hint={endingToday ? `${endingToday} di antaranya berakhir hari ini` : undefined} />
          <StatCard label="Pelanggan Aktif" value={filled + endingToday} hint={pending.c ? `${pending.c} transaksi menunggu pembayaran` : undefined} />
          <StatCard label="Dana Masuk" value={formatRupiah(fin.income)} hint={`${month.label} · total ${formatRupiah((await totalIncomeAllTime(db)))}`} />
          <StatCard label="Total HPP" value={formatRupiah(fin.hpp)} hint={month.label} />
          <StatCard label="Biaya Operasional" value={formatRupiah(fin.opex)} hint={month.label} />
          <StatCard
            label={fin.profit >= 0 ? "Profit" : "Loss"}
            value={formatRupiah(fin.profit)}
            tone={fin.profit >= 0 ? "good" : "bad"}
            hint={month.label}
          />
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Status Slot</h2>
            <Link href="/slot" className="text-sm text-brand hover:underline">Kelola slot →</Link>
          </div>
          <SlotCards slots={slots} />
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Transaksi Terbaru</h2>
            <Link href="/riwayat" className="text-sm text-brand hover:underline">Lihat semua →</Link>
          </div>
          <TransactionTable rows={recent} freeSlots={(await slotOptions(db, today)).free} today={today} />
        </section>
      </div>
    </>
  );
}

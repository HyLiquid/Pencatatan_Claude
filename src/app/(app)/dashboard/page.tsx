import Link from "next/link";
import { Layers, UserCheck, CircleCheck, Users, Wallet, Receipt, CreditCard, TrendingUp } from "lucide-react";
import { getDb } from "@/db";
import { financeSummary, totalIncomeAllTime } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { countPending, listTransactions, slotOptions } from "@/lib/queries";
import { formatRupiah } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { ExpiryAlert, PageHeader, StatCard } from "@/components/ui";
import { SlotCards } from "@/components/slots";
import { TransactionTable } from "@/components/transactions";

export default async function DashboardPage() {
  const db = await getDb();
  const today = requestToday();
  const month = resolvePeriod("bulanan", today);
  // Semua data dashboard diambil paralel; data slot dipakai bersama dengan layout.
  const [slots, fin, pendingCount, recent, incomeAll] = await Promise.all([
    slotsOverviewForRequest(today),
    financeSummary(db, month.from, month.to),
    countPending(db),
    listTransactions(db, { limit: 6 }, today),
    totalIncomeAllTime(db),
  ]);
  const pending = { c: pendingCount };
  const expiring = slots.filter((s) => s.status === "akan_berakhir");
  const freeSlots = (await slotOptions(db, today, slots)).free;
  const total = slots.length;
  const filled = slots.filter((s) => s.status === "terisi").length;
  const perAccount = [...new Map(slots.map((s) => [s.account_id, s.account_name])).entries()].map(([id, name]) => {
    const mine = slots.filter((s) => s.account_id === id);
    return `${name}: ${mine.filter((s) => s.status === "terisi").length}/${mine.length}`;
  });
  const endingToday = slots.filter((s) => s.status === "akan_berakhir").length;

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
        <ExpiryAlert items={expiring} />

        <section className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
          <StatCard index={0} icon={Layers} gradient="violet" label="Total Slot" value={total} hint={`${perAccount.length} akun Claude`} />
          <StatCard index={1} icon={UserCheck} gradient="sky" label="Slot Terisi" value={filled} tone={total > 0 && filled === total ? "warn" : "default"} hint={perAccount.join(" · ")} />
          <StatCard index={2} icon={CircleCheck} gradient="emerald" label="Slot Tersedia" value={total - filled} tone="good" hint={endingToday ? `${endingToday} di antaranya berakhir hari ini` : undefined} />
          <StatCard index={3} icon={Users} gradient="orange" label="Pelanggan Aktif" value={filled + endingToday} hint={pending.c ? `${pending.c} transaksi menunggu pembayaran` : undefined} />
          <StatCard index={4} icon={Wallet} gradient="emerald" label="Dana Masuk" value={formatRupiah(fin.income)} hint={`${month.label} · total ${formatRupiah(incomeAll)}`} />
          <StatCard index={5} icon={Receipt} gradient="violet" label="Total HPP" value={formatRupiah(fin.hpp)} hint={month.label} />
          <StatCard index={6} icon={CreditCard} gradient="sky" label="Biaya Operasional" value={formatRupiah(fin.opex)} hint={month.label} />
          <StatCard
            index={7}
            icon={TrendingUp}
            gradient="orange"
            label={fin.profit >= 0 ? "Profit" : "Loss"}
            value={formatRupiah(fin.profit)}
            tone={fin.profit >= 0 ? "good" : "bad"} trend={fin.profit >= 0 ? "up" : "down"}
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
          <TransactionTable rows={recent} freeSlots={freeSlots} today={today} />
        </section>
      </div>
    </>
  );
}

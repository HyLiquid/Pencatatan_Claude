import Link from "next/link";
import { Plus } from "lucide-react";
import { getDb } from "@/db";
import { financeSummary, totalIncomeAllTime } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { countPending, listTransactions, slotOptions } from "@/lib/queries";
import { formatRupiah } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { CashSummary, ExpiryAlert, PageHeader, StatStrip } from "@/components/ui";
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
  const accountsFill = [...new Map(slots.map((s) => [s.account_id, s.account_name])).entries()].map(([id, name]) => {
    const mine = slots.filter((s) => s.account_id === id);
    return { id, name, used: mine.filter((s) => s.status === "terisi").length, total: mine.length };
  });
  const perAccount = accountsFill;
  const endingToday = slots.filter((s) => s.status === "akan_berakhir").length;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Slot dan kas ${month.label}`}
        actions={
          <Link href="/transaksi?baru=1" className="btn-primary">
            <Plus size={16} aria-hidden /> Transaksi baru
          </Link>
        }
      />
      <div className="space-y-8">
        <ExpiryAlert items={expiring} />

        <section className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex flex-col gap-4">
            <StatStrip
              items={[
                { label: "Total slot", value: total, hint: `${perAccount.length} akun Claude` },
                { label: "Terisi", value: filled, tone: total > 0 && filled === total ? "warn" : "default", hint: total ? `${Math.round((filled / total) * 100)}% dari total` : undefined },
                { label: "Tersedia", value: total - filled, hint: endingToday ? `${endingToday} berakhir hari ini` : undefined },
                { label: "Pelanggan aktif", value: filled + endingToday, hint: pending.c ? `${pending.c} menunggu bayar` : undefined },
              ]}
            />
            <div className="card flex flex-1 flex-col justify-center p-4 sm:p-5">
              <p className="text-sm text-muted-foreground">Keterisian per akun</p>
              <ul className="mt-3 space-y-3">
                {accountsFill.map((a) => (
                  <li key={a.id} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate text-foreground">{a.name}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className="block h-full rounded-full bg-foreground/50" style={{ width: `${a.total ? (a.used / a.total) * 100 : 0}%` }} />
                    </span>
                    <span className="tabular-nums text-faint">
                      {a.used}/{a.total}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <CashSummary
            title={`Kas ${month.label}`}
            income={fin.income}
            hpp={fin.hpp}
            opex={fin.opex}
            profit={fin.profit}
            note={`${fin.total_transactions} transaksi lunas`}
            footer={
              <span className="flex items-center justify-between gap-3">
                <span>Dana masuk sepanjang waktu {formatRupiah(incomeAll)}</span>
                <Link href="/laporan" className="text-muted-foreground transition-colors hover:text-foreground">Laporan</Link>
              </span>
            }
          />
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-title">Status slot</h2>
            <Link href="/slot" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Kelola slot</Link>
          </div>
          <SlotCards slots={slots} />
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-title">Transaksi terbaru</h2>
            <Link href="/riwayat" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Lihat semua</Link>
          </div>
          <TransactionTable rows={recent} freeSlots={freeSlots} today={today} />
        </section>
      </div>
    </>
  );
}

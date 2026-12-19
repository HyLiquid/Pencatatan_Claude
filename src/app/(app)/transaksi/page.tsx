import { getDb } from "@/db";
import { createTransactionAction } from "@/app/actions";
import { activePackages, countPending, listTransactions, slotOptions } from "@/lib/queries";
import { timeJakarta } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { ActionForm, TransactionFields } from "@/components/client";
import { PageHeader, shownCount } from "@/components/ui";
import { TransactionTable } from "@/components/transactions";

/** Baris daftar transaksi yang dirender per langkah (riwayat lengkap ada di menu Riwayat). */
const STEP = 50;

export default async function TransaksiPage({ searchParams }: { searchParams: Promise<{ tab?: string; tampil?: string }> }) {
  const { tab = "semua", tampil } = await searchParams;
  const shown = shownCount(tampil, STEP);
  const db = await getDb();
  const today = requestToday();
  const status = tab === "belum_lunas" ? "belum_lunas" : tab === "aktif" ? "aktif" : undefined;
  const [overview, packages, rows, pendingCount] = await Promise.all([
    slotsOverviewForRequest(today),
    activePackages(db),
    listTransactions(db, { status, limit: shown + 1 }, today), // +1 untuk tahu masih ada baris berikutnya
    countPending(db),
  ]);
  const opts = await slotOptions(db, today, overview);
  const freeSlots = opts.free;

  return (
    <>
      <PageHeader title="Transaksi" subtitle="Catat pembelian baru, perpanjangan, dan konfirmasi pembayaran" />
      <div className="grid gap-6 2xl:grid-cols-[440px_1fr]">
        <section className="card h-fit max-w-3xl p-5">
          <h2 className="mb-1 section-title">Transaksi baru</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Slot kosong:{" "}
            {opts.accounts.map((a) => `${a.account_name} ${a.free}/${a.total}`).join(" · ") || "belum ada akun"}
          </p>
          {packages.length === 0 ? (
            <p className="text-sm text-bad">Belum ada paket aktif. Tambahkan di menu Pengaturan.</p>
          ) : (
            <ActionForm action={createTransactionAction} submitLabel="Simpan transaksi" submitClassName="btn-primary w-full" resetOnSuccess inline>
              <TransactionFields
                packages={packages}
                customers={[]}
                slots={opts.slots}
                accounts={opts.accounts}
                today={today}
                now={timeJakarta()}
              />
            </ActionForm>
          )}
        </section>
        <section className="min-w-0">
          <div className="mb-3 flex gap-1 rounded-lg bg-muted p-1 text-sm sm:w-fit">
            {[
              ["semua", "Semua"],
              ["belum_lunas", `Belum lunas${pendingCount ? ` (${pendingCount})` : ""}`],
              ["aktif", "Aktif"],
            ].map(([k, l]) => (
              <a key={k} href={`/transaksi?tab=${k}`} className={`flex-1 whitespace-nowrap rounded px-3 py-1.5 text-center transition-colors duration-150 ${tab === k ? "bg-popover text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {l}
              </a>
            ))}
          </div>
          <TransactionTable rows={rows.slice(0, shown)} freeSlots={freeSlots} today={today} />
          {rows.length > shown && (
            <div className="mt-4 flex justify-center">
              <a href={`/transaksi?tab=${tab}&tampil=${shown + STEP}`} className="btn-secondary btn-sm">Tampilkan {STEP} lagi</a>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

import { getDb } from "@/db";
import { listTransactions, packageNames, slotOptions } from "@/lib/queries";
import { listAccounts, listSlotsAll } from "@/lib/subscription";
import { formatRupiah } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { PageHeader, ShowMore, shownCount } from "@/components/ui";
import { TransactionTable } from "@/components/transactions";

type SP = { q?: string; from?: string; to?: string; package?: string; status?: string; slot?: string; account?: string; tampil?: string };

/** Baris yang dirender per langkah. Jumlah & total tetap dihitung dari seluruh hasil filter. */
const STEP = 100;

export default async function RiwayatPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { tampil, ...sp } = await searchParams;
  const shown = shownCount(tampil, STEP);
  const db = await getDb();
  const today = requestToday();
  const [rows, accounts, allSlots, overview, pkgNames] = await Promise.all([
    listTransactions(db, sp, today),
    listAccounts(db),
    listSlotsAll(db),
    slotsOverviewForRequest(today),
    packageNames(db),
  ]);
  const freeSlots = (await slotOptions(db, today, overview)).free;
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  const paidTotal = rows.filter((r) => r.payment_status === "lunas" && r.subscription_status !== "dibatalkan").reduce((s, r) => s + r.price, 0);

  return (
    <>
      <PageHeader
        title="Riwayat pembelian"
        subtitle="Seluruh pembelian pertama dan perpanjangan, termasuk pelanggan yang sudah tidak aktif"
        actions={
          <>
            <a className="btn-secondary" href={`/api/export/riwayat?format=csv&${qs}`}>Ekspor CSV</a>
            <a className="btn-secondary" href={`/api/export/riwayat?format=xlsx&${qs}`}>Ekspor Excel</a>
          </>
        }
      />
      <form className="card mb-4 grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
        <div className="col-span-2">
          <label className="label">Nama / No. transaksi</label>
          <input name="q" defaultValue={sp.q} className="input" placeholder="Cari…" />
        </div>
        <div>
          <label className="label">Dari tanggal</label>
          <input name="from" type="date" defaultValue={sp.from} className="input" />
        </div>
        <div>
          <label className="label">Sampai tanggal</label>
          <input name="to" type="date" defaultValue={sp.to} className="input" />
        </div>
        <div>
          <label className="label">Paket</label>
          <select name="package" defaultValue={sp.package ?? ""} className="input">
            <option value="">Semua</option>
            {pkgNames.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Status</label>
          <select name="status" defaultValue={sp.status ?? ""} className="input">
            <option value="">Semua</option>
            <option value="lunas">Lunas</option>
            <option value="belum_lunas">Belum lunas</option>
            <option value="aktif">Langganan aktif</option>
            <option value="berakhir">Langganan berakhir</option>
            <option value="dibatalkan">Dibatalkan</option>
          </select>
        </div>
        <div>
          <label className="label">Akun</label>
          <select name="account" defaultValue={sp.account ?? ""} className="input">
            <option value="">Semua akun</option>
            {accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.account_name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Slot</label>
          <select name="slot" defaultValue={sp.slot ?? ""} className="input">
            <option value="">Semua</option>
            {allSlots.map((s) => <option key={s.slot_id} value={s.slot_id}>{s.label}{s.is_active ? "" : " (nonaktif)"}</option>)}
          </select>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-4">
          <button className="btn-primary">Terapkan filter</button>
          <a href="/riwayat" className="btn-ghost">Reset</a>
          <p className="w-full text-sm tabular-nums text-muted-foreground sm:ml-auto sm:w-auto">
            {rows.length} transaksi · lunas {formatRupiah(paidTotal)}
          </p>
        </div>
      </form>
      <TransactionTable rows={rows.slice(0, shown)} freeSlots={freeSlots} today={today} />
      <ShowMore shown={shown} total={rows.length} step={STEP} basePath="/riwayat" params={qs} />
    </>
  );
}

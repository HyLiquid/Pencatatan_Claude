import { getDb } from "@/db";
import { financeSummary, reportDetail } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/time";
import { Badge, Empty, PageHeader, StatCard, TableWrap } from "@/components/ui";

type SP = { periode?: string; tanggal?: string; from?: string; to?: string };

export default async function LaporanPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const db = await getDb();
  const today = todayJakarta();
  const p = resolvePeriod(sp.periode ?? "bulanan", sp.tanggal || today, sp.from, sp.to);
  const s = (await financeSummary(db, p.from, p.to));
  const rows = (await reportDetail(db, p.from, p.to));
  const qs = new URLSearchParams({ periode: p.type, tanggal: sp.tanggal || today, from: p.from, to: p.to }).toString();

  return (
    <>
      <PageHeader
        title="Laporan Keuangan"
        subtitle={p.label}
        actions={
          <>
            <a className="btn-secondary" href={`/api/export/laporan?format=csv&${qs}`}>Ekspor CSV</a>
            <a className="btn-secondary" href={`/api/export/laporan?format=xlsx&${qs}`}>Ekspor Excel</a>
          </>
        }
      />
      <form className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="label">Periode</label>
          <select name="periode" defaultValue={p.type} className="input">
            <option value="harian">Harian</option>
            <option value="mingguan">Mingguan</option>
            <option value="bulanan">Bulanan</option>
            <option value="tahunan">Tahunan</option>
            <option value="custom">Rentang tanggal khusus</option>
          </select>
        </div>
        <div>
          <label className="label">Tanggal acuan (harian/mingguan/bulanan/tahunan)</label>
          <input type="date" name="tanggal" defaultValue={sp.tanggal || today} className="input" />
        </div>
        <div>
          <label className="label">Dari (khusus)</label>
          <input type="date" name="from" defaultValue={p.type === "custom" ? p.from : ""} className="input" />
        </div>
        <div>
          <label className="label">Sampai (khusus)</label>
          <input type="date" name="to" defaultValue={p.type === "custom" ? p.to : ""} className="input" />
        </div>
        <div className="flex items-end">
          <button className="btn-primary w-full">Tampilkan laporan</button>
        </div>
      </form>

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatCard label="Total Transaksi" value={s.total_transactions} hint="Transaksi lunas" />
          <StatCard label="Total Pelanggan" value={s.total_customers} hint="Pelanggan yang membayar" />
          <StatCard label="Total Dana Masuk" value={formatRupiah(s.income)} />
          <StatCard label="Total HPP" value={formatRupiah(s.hpp)} />
          <StatCard label="Biaya Operasional" value={formatRupiah(s.opex)} />
          <StatCard label={s.profit >= 0 ? "Profit" : "Loss"} value={formatRupiah(s.profit)} tone={s.profit >= 0 ? "good" : "bad"} />
        </div>

        <section>
          <h2 className="mb-3 font-semibold text-foreground">Rincian ({formatTanggal(p.from)} – {formatTanggal(p.to)})</h2>
          <TableWrap>
            {rows.length === 0 ? <Empty>Tidak ada data pada periode ini.</Empty> : (
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Jenis</th><th>Referensi</th><th>Keterangan</th><th className="text-right">Nominal</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.kind + r.reference}>
                      <td className="whitespace-nowrap">{formatTanggal(r.date)}</td>
                      <td><Badge tone={r.kind === "Pemasukan" ? "green" : r.kind === "HPP" ? "amber" : "slate"}>{r.kind}</Badge></td>
                      <td className="font-mono text-xs">{r.reference}</td>
                      <td>{r.description}</td>
                      <td className={`whitespace-nowrap text-right tabular-nums ${r.amount < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>{formatRupiah(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/50 font-semibold">
                    <td colSpan={4} className="px-3 py-2.5">Profit/Loss</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${s.profit < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>{formatRupiah(s.profit)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </TableWrap>
        </section>
      </div>
    </>
  );
}

import { getDb } from "@/db";
import { ShoppingBag, Users, Wallet, Receipt, CreditCard, TrendingUp } from "lucide-react";
import { financeByAccount, financeSummary, reportDetail } from "@/lib/finance";
import { listAccounts } from "@/lib/subscription";
import { parseFilter, type FilterParams } from "@/lib/filter";
import { ReportFilter } from "@/components/report-filter";
import { resolvePeriod } from "@/lib/period";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/time";
import { Badge, Empty, PageHeader, StatCard, TableWrap } from "@/components/ui";

export default async function LaporanPage({ searchParams }: { searchParams: Promise<FilterParams> }) {
  const sp = await searchParams;
  const db = await getDb();
  const today = todayJakarta();
  const accounts = await listAccounts(db);
  const { akun } = parseFilter(sp);
  const p = resolvePeriod(sp.periode ?? "bulanan", sp.tanggal || today, sp.from, sp.to);
  const accName = akun ? accounts.find((x) => x.account_id === akun)?.account_name ?? "Akun" : "Semua akun (gabungan)";
  const s = await financeSummary(db, p.from, p.to, akun);
  const rows = await reportDetail(db, p.from, p.to, akun);
  const byAcc = akun ? null : await financeByAccount(db, p.from, p.to);
  const qs = new URLSearchParams({ periode: p.type, tanggal: sp.tanggal || today, from: p.from, to: p.to, ...(akun ? { akun: String(akun) } : {}) }).toString();

  return (
    <>
      <PageHeader
        title="Laporan Keuangan"
        subtitle={`${accName} · ${p.label}`}
        actions={
          <>
            <a className="btn-secondary" href={`/api/export/laporan?format=csv&${qs}`}>Ekspor CSV</a>
            <a className="btn-secondary" href={`/api/export/laporan?format=xlsx&${qs}`}>Ekspor Excel</a>
          </>
        }
      />
      <ReportFilter period={p} params={sp} today={today} accounts={accounts} action="/laporan" />

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-3">
          <StatCard index={0} icon={ShoppingBag} gradient="orange" label="Total Transaksi" value={s.total_transactions} hint="Transaksi lunas" />
          <StatCard index={1} icon={Users} gradient="violet" label="Total Pelanggan" value={s.total_customers} hint="Pelanggan yang membayar" />
          <StatCard index={2} icon={Wallet} gradient="emerald" label="Total Dana Masuk" value={formatRupiah(s.income)} />
          <StatCard index={3} icon={Receipt} gradient="violet" label="Total HPP" value={formatRupiah(s.hpp)} />
          <StatCard index={4} icon={CreditCard} gradient="sky" label="Biaya Operasional" value={formatRupiah(s.opex)} />
          <StatCard index={5} icon={TrendingUp} gradient="orange" label={s.profit >= 0 ? "Profit" : "Loss"} value={formatRupiah(s.profit)} tone={s.profit >= 0 ? "good" : "bad"} trend={s.profit >= 0 ? "up" : "down"} />
        </div>

        {byAcc && byAcc.rows.length > 0 && (
          <section>
            <h2 className="mb-3 font-semibold text-foreground">Per akun</h2>
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th>Akun</th>
                    <th className="text-right">Transaksi</th>
                    <th className="text-right">Dana masuk</th>
                    <th className="text-right">HPP</th>
                    <th className="text-right">Biaya</th>
                    <th className="text-right">Profit/Loss</th>
                  </tr>
                </thead>
                <tbody>
                  {byAcc.rows.map((r) => (
                    <tr key={r.account_name}>
                      <td className="font-medium">
                        {r.account_id ? (
                          <a className="hover:underline" href={`/laporan?${new URLSearchParams({ periode: "custom", from: p.from, to: p.to, akun: String(r.account_id) })}`}>
                            {r.account_name}
                          </a>
                        ) : (
                          r.account_name
                        )}
                      </td>
                      <td className="text-right tabular-nums">{r.total_transactions}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(r.income)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(r.hpp)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(r.opex)}</td>
                      <td className={`whitespace-nowrap text-right font-medium tabular-nums ${r.profit < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>{formatRupiah(r.profit)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/50 font-semibold">
                    <td className="px-3 py-2.5">Gabungan</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{byAcc.all.total_transactions}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatRupiah(byAcc.all.income)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatRupiah(byAcc.all.hpp)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatRupiah(byAcc.all.opex)}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${byAcc.all.profit < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>{formatRupiah(byAcc.all.profit)}</td>
                  </tr>
                </tfoot>
              </table>
            </TableWrap>
          </section>
        )}

        <section>
          <h2 className="mb-3 font-semibold text-foreground">Rincian ({formatTanggal(p.from)} – {formatTanggal(p.to)})</h2>
          <TableWrap>
            {rows.length === 0 ? <Empty>Tidak ada data pada periode ini.</Empty> : (
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Jenis</th><th>Akun</th><th>Referensi</th><th>Keterangan</th><th className="text-right">Nominal</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.kind + r.reference}>
                      <td className="whitespace-nowrap">{formatTanggal(r.date)}</td>
                      <td><Badge tone={r.kind === "Pemasukan" ? "green" : r.kind === "HPP" ? "amber" : "slate"}>{r.kind}</Badge></td>
                      <td className="whitespace-nowrap text-muted-foreground">{r.account}</td>
                      <td className="font-mono text-xs">{r.reference}</td>
                      <td>{r.description}</td>
                      <td className={`whitespace-nowrap text-right tabular-nums ${r.amount < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>{formatRupiah(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/50 font-semibold">
                    <td colSpan={5} className="px-3 py-2.5">Profit/Loss</td>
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

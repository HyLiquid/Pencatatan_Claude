import { getDb } from "@/db";
import { financeByAccount, financeSummary, reportDetail } from "@/lib/finance";
import { listAccounts } from "@/lib/subscription";
import { parseFilter, type FilterParams } from "@/lib/filter";
import { ReportFilter } from "@/components/report-filter";
import { resolvePeriod } from "@/lib/period";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/time";
import { Badge, CashSummary, Empty, PageHeader, StatCard, TableWrap } from "@/components/ui";

export default async function LaporanPage({ searchParams }: { searchParams: Promise<FilterParams> }) {
  const sp = await searchParams;
  const db = await getDb();
  const today = todayJakarta();
  const { akun } = parseFilter(sp);
  const p = resolvePeriod(sp.periode ?? "bulanan", sp.tanggal || today, sp.from, sp.to);
  const [accounts, s, rows, byAcc] = await Promise.all([
    listAccounts(db),
    financeSummary(db, p.from, p.to, akun),
    reportDetail(db, p.from, p.to, akun),
    akun ? null : financeByAccount(db, p.from, p.to),
  ]);
  const accName = akun ? accounts.find((x) => x.account_id === akun)?.account_name ?? "Akun" : "Semua akun (gabungan)";
  const qs = new URLSearchParams({ periode: p.type, tanggal: sp.tanggal || today, from: p.from, to: p.to, ...(akun ? { akun: String(akun) } : {}) }).toString();

  return (
    <>
      <PageHeader
        title="Laporan keuangan"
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
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <CashSummary title={`Kas · ${accName}`} income={s.income} hpp={s.hpp} opex={s.opex} profit={s.profit} note={p.label} />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
            <StatCard label="Transaksi lunas" value={s.total_transactions} />
            <StatCard label="Pelanggan yang membayar" value={s.total_customers} />
          </div>
        </div>

        {byAcc && byAcc.rows.length > 0 && (
          <section>
            <h2 className="mb-3 section-title">Per akun</h2>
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
                      <td className={`whitespace-nowrap text-right font-medium tabular-nums ${r.profit < 0 ? "text-bad" : "text-ok"}`}>{formatRupiah(r.profit)}</td>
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
                    <td className={`px-3 py-2.5 text-right tabular-nums ${byAcc.all.profit < 0 ? "text-bad" : "text-ok"}`}>{formatRupiah(byAcc.all.profit)}</td>
                  </tr>
                </tfoot>
              </table>
            </TableWrap>
          </section>
        )}

        <section>
          <h2 className="mb-3 section-title">Rincian ({formatTanggal(p.from)} – {formatTanggal(p.to)})</h2>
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
                      <td className={`whitespace-nowrap text-right tabular-nums ${r.amount < 0 ? "text-bad" : "text-ok"}`}>{formatRupiah(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/50 font-semibold">
                    <td colSpan={5} className="px-3 py-2.5">Profit/Loss</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${s.profit < 0 ? "text-bad" : "text-ok"}`}>{formatRupiah(s.profit)}</td>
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

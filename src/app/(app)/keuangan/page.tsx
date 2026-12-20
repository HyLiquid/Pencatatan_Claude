import { getDb } from "@/db";
import { listAccounts } from "@/lib/subscription";
import { ReportFilter } from "@/components/report-filter";
import { parseFilter, type FilterParams } from "@/lib/filter";
import { deleteExpenseAction, deleteHppAction, saveExpenseAction, saveHppAction } from "@/app/actions";
import { financeSummary } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { addDays, formatBulan, formatRupiah, formatTanggal, todayJakarta } from "@/lib/time";
import { ActionForm, Modal } from "@/components/client";
import { CashSummary, Empty, PageHeader, TableWrap } from "@/components/ui";

type Acc = { account_id: number; account_name: string };
type Hpp = { hpp_id: number; account_id: number | null; account_name: string; period: string; amount: number; payment_date: string; description: string | null };
type Exp = { expense_id: number; account_id: number | null; acc: string | null; expense_date: string; category: string; amount: number; description: string | null };

function HppFields({ h, today, accounts, defaultAccount }: { h?: Hpp; today: string; accounts: Acc[]; defaultAccount?: number | null }) {
  return (
    <>
      {h && <input type="hidden" name="hpp_id" value={h.hpp_id} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label">Akun Claude *</label>
          <select name="account_id" className="input" defaultValue={h?.account_id ?? defaultAccount ?? accounts[0]?.account_id} required>
            {accounts.map((a) => (
              <option key={a.account_id} value={a.account_id}>
                {a.account_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Periode biaya *</label>
          <input name="period" type="month" className="input" defaultValue={h?.period ?? today.slice(0, 7)} required />
        </div>
        <div>
          <label className="label">Nominal (Rp) *</label>
          <input name="amount" className="input" inputMode="numeric" defaultValue={h?.amount} required />
        </div>
        <div className="col-span-2">
          <label className="label">Tanggal pembayaran biaya *</label>
          <input name="payment_date" type="date" className="input" defaultValue={h?.payment_date ?? today} required />
        </div>
        <div className="col-span-2">
          <label className="label">Keterangan</label>
          <input name="description" className="input" defaultValue={h?.description ?? ""} />
        </div>
      </div>
    </>
  );
}

function ExpenseFields({ e, today, accounts, defaultAccount }: { e?: Exp; today: string; accounts: Acc[]; defaultAccount?: number | null }) {
  return (
    <>
      {e && <input type="hidden" name="expense_id" value={e.expense_id} />}
      <div className="mb-3">
        <label className="label">Untuk akun</label>
        <select name="account_id" className="input" defaultValue={e ? (e.account_id ?? "") : (defaultAccount ?? "")}>
          <option value="">Umum (semua akun)</option>
          {accounts.map((a) => (
            <option key={a.account_id} value={a.account_id}>
              {a.account_name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Tanggal *</label>
          <input name="expense_date" type="date" className="input" defaultValue={e?.expense_date ?? today} required />
        </div>
        <div>
          <label className="label">Nominal (Rp) *</label>
          <input name="amount" className="input" inputMode="numeric" defaultValue={e?.amount} required />
        </div>
        <div className="col-span-2">
          <label className="label">Kategori *</label>
          <input name="category" className="input" list="exp-cats" defaultValue={e?.category} required />
          <datalist id="exp-cats">
            <option>Internet</option><option>Iklan / Promosi</option><option>Biaya Transfer</option><option>Lainnya</option>
          </datalist>
        </div>
        <div className="col-span-2">
          <label className="label">Keterangan</label>
          <input name="description" className="input" defaultValue={e?.description ?? ""} />
        </div>
      </div>
    </>
  );
}

export default async function KeuanganPage({ searchParams }: { searchParams: Promise<FilterParams & { bulan?: string }> }) {
  const sp = await searchParams;
  const db = await getDb();
  const today = todayJakarta();
  const { akun } = parseFilter(sp);
  const ref = sp.bulan && /^\d{4}-\d{2}$/.test(sp.bulan) ? `${sp.bulan}-01` : sp.tanggal || today;
  const p = resolvePeriod(sp.periode ?? "bulanan", ref, sp.from, sp.to);
  const af = akun ? " AND account_id = ?" : "";
  const aa = akun ? [akun] : [];
  // Semua query halaman ini tidak saling bergantung, jadi dijalankan paralel.
  const [accounts, s, hpp, exp, income] = await Promise.all([
  listAccounts(db),
  financeSummary(db, p.from, p.to, akun),
  db.all<Hpp>(`SELECT * FROM hpp WHERE payment_date BETWEEN ? AND ?${af} ORDER BY payment_date DESC`, p.from, p.to, ...aa),
  db.all<Exp>(
    `SELECT o.*, a.account_name acc FROM operational_expenses o LEFT JOIN accounts a ON a.account_id=o.account_id
     WHERE o.expense_date BETWEEN ? AND ?${akun ? " AND o.account_id = ?" : ""} ORDER BY o.expense_date DESC`,
    p.from, p.to, ...aa,
  ),
  db.all<{ transaction_id: string; customer_name: string; package_name: string; type: string; price: number; paid_at: string; acc: string | null }>(
    `SELECT t.transaction_id, c.customer_name, t.package_name, t.type, t.price, t.paid_at, a.account_name acc FROM transactions t
     JOIN customers c ON c.customer_id=t.customer_id LEFT JOIN accounts a ON a.account_id=t.account_id
     WHERE t.payment_status='lunas' AND t.subscription_status!='dibatalkan' AND t.paid_at >= ? AND t.paid_at < ?${akun ? " AND t.account_id = ?" : ""}
     ORDER BY t.paid_at DESC`,
    p.from, addDays(p.to, 1), ...aa,
  ),
  ]);
  const accName = akun ? accounts.find((x) => x.account_id === akun)?.account_name ?? "Akun" : "Semua akun";

  return (
    <>
      <PageHeader
        title="Keuangan"
        subtitle={`${accName} · ${p.label}`}
      />
      <ReportFilter period={p} params={sp} today={today} accounts={accounts} action="/keuangan" />
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          <CashSummary title={`Kas · ${accName}`} income={s.income} hpp={s.hpp} opex={s.opex} profit={s.profit} note={`${s.total_transactions} transaksi lunas`} />
          <nav aria-label="Bagian halaman" className="card divide-y divide-border self-start">
            {[
              { href: "#hpp", label: "HPP", count: `${hpp.length} catatan`, total: hpp.reduce((a, h) => a + h.amount, 0) },
              { href: "#biaya", label: "Biaya operasional", count: `${exp.length} catatan`, total: exp.reduce((a, e) => a + e.amount, 0) },
              { href: "#pemasukan", label: "Pemasukan", count: `${income.length} transaksi`, total: income.reduce((a, i) => a + i.price, 0) },
            ].map((r) => (
              <a key={r.href} href={r.href} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 first:rounded-t-xl last:rounded-b-xl hover:bg-muted/50 sm:px-5">
                <span>
                  <span className="block text-sm">{r.label}</span>
                  <span className="text-xs text-faint">{r.count}</span>
                </span>
                <span className="text-sm tabular-nums text-muted-foreground">{formatRupiah(r.total)}</span>
              </a>
            ))}
          </nav>
        </div>

        <section id="hpp" className="scroll-mt-20">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="section-title">HPP (biaya langganan akun Claude)</h2>
              <p className="text-xs text-muted-foreground">Dicatat per akun per bulan — tidak bertambah karena perpanjangan pelanggan.</p>
            </div>
            <Modal trigger="Catat HPP" triggerClassName="btn-primary" title="Catat HPP">
              <ActionForm action={saveHppAction}><HppFields today={today} accounts={accounts} defaultAccount={akun} /></ActionForm>
            </Modal>
          </div>
          <TableWrap>
            {hpp.length === 0 ? <Empty>Belum ada HPP pada {p.label}.</Empty> : (
              <table className="table">
                <thead><tr><th>Akun</th><th>Periode</th><th>Tgl bayar</th><th>Keterangan</th><th className="text-right">Nominal</th><th>Aksi</th></tr></thead>
                <tbody>
                  {hpp.map((h) => (
                    <tr key={h.hpp_id}>
                      <td className="font-medium">{h.account_name}</td>
                      <td className="whitespace-nowrap">{formatBulan(h.period)}</td>
                      <td className="whitespace-nowrap">{formatTanggal(h.payment_date)}</td>
                      <td>{h.description || "—"}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(h.amount)}</td>
                      <td>
                        <div className="flex gap-1.5">
                          <Modal trigger="Edit" title="Edit HPP"><ActionForm action={saveHppAction}><HppFields h={h} today={today} accounts={accounts} /></ActionForm></Modal>
                          <ActionForm action={deleteHppAction} inline className="inline" submitLabel="Hapus" submitClassName="btn-ghost btn-sm text-bad" confirm="Hapus data HPP ini?">
                            <input type="hidden" name="hpp_id" value={h.hpp_id} />
                          </ActionForm>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TableWrap>
        </section>

        <section id="biaya" className="scroll-mt-20">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Biaya operasional lainnya</h2>
            <Modal trigger="Catat biaya" triggerClassName="btn-primary" title="Catat biaya operasional">
              <ActionForm action={saveExpenseAction}><ExpenseFields today={today} accounts={accounts} defaultAccount={akun} /></ActionForm>
            </Modal>
          </div>
          <TableWrap>
            {exp.length === 0 ? <Empty>Belum ada biaya operasional pada {p.label}.</Empty> : (
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Akun</th><th>Kategori</th><th>Keterangan</th><th className="text-right">Nominal</th><th>Aksi</th></tr></thead>
                <tbody>
                  {exp.map((e) => (
                    <tr key={e.expense_id}>
                      <td className="whitespace-nowrap">{formatTanggal(e.expense_date)}</td>
                      <td className="whitespace-nowrap text-muted-foreground">{e.acc ?? "Umum"}</td>
                      <td className="font-medium">{e.category}</td>
                      <td>{e.description || "—"}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(e.amount)}</td>
                      <td>
                        <div className="flex gap-1.5">
                          <Modal trigger="Edit" title="Edit biaya"><ActionForm action={saveExpenseAction}><ExpenseFields e={e} today={today} accounts={accounts} /></ActionForm></Modal>
                          <ActionForm action={deleteExpenseAction} inline className="inline" submitLabel="Hapus" submitClassName="btn-ghost btn-sm text-bad" confirm="Hapus biaya ini?">
                            <input type="hidden" name="expense_id" value={e.expense_id} />
                          </ActionForm>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TableWrap>
        </section>

        <section id="pemasukan" className="scroll-mt-20">
          <h2 className="mb-3 section-title">Pemasukan dari transaksi</h2>
          <TableWrap>
            {income.length === 0 ? <Empty>Belum ada pemasukan pada {p.label}.</Empty> : (
              <table className="table">
                <thead><tr><th>Tgl bayar</th><th>No. transaksi</th><th>Akun</th><th>Pelanggan</th><th>Paket</th><th className="text-right">Nominal</th></tr></thead>
                <tbody>
                  {income.map((i) => (
                    <tr key={i.transaction_id}>
                      <td className="whitespace-nowrap">{formatTanggal(i.paid_at)}</td>
                      <td className="font-mono text-xs">{i.transaction_id}</td>
                      <td className="whitespace-nowrap text-muted-foreground">{i.acc ?? "—"}</td>
                      <td>{i.customer_name}</td>
                      <td>{i.package_name} <span className="text-xs text-faint">({i.type})</span></td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(i.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TableWrap>
        </section>
      </div>
    </>
  );
}

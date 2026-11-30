import { getDb } from "@/db";
import { deleteExpenseAction, deleteHppAction, saveExpenseAction, saveHppAction } from "@/app/actions";
import { financeSummary } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { formatBulan, formatRupiah, formatTanggal, todayJakarta } from "@/lib/time";
import { ActionForm, Modal } from "@/components/client";
import { Empty, PageHeader, StatCard, TableWrap } from "@/components/ui";

type Hpp = { hpp_id: number; account_name: string; period: string; amount: number; payment_date: string; description: string | null };
type Exp = { expense_id: number; expense_date: string; category: string; amount: number; description: string | null };

function HppFields({ h, today }: { h?: Hpp; today: string }) {
  return (
    <>
      {h && <input type="hidden" name="hpp_id" value={h.hpp_id} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label">Nama akun Claude *</label>
          <input name="account_name" className="input" defaultValue={h?.account_name ?? "Akun Claude 1"} required />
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

function ExpenseFields({ e, today }: { e?: Exp; today: string }) {
  return (
    <>
      {e && <input type="hidden" name="expense_id" value={e.expense_id} />}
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

export default async function KeuanganPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const { bulan } = await searchParams;
  const db = await getDb();
  const today = todayJakarta();
  const ref = bulan && /^\d{4}-\d{2}$/.test(bulan) ? `${bulan}-01` : today;
  const p = resolvePeriod("bulanan", ref);
  const s = (await financeSummary(db, p.from, p.to));
  const hpp = await db.all("SELECT * FROM hpp WHERE payment_date BETWEEN ? AND ? ORDER BY payment_date DESC", p.from, p.to) as Hpp[];
  const exp = await db.all("SELECT * FROM operational_expenses WHERE expense_date BETWEEN ? AND ? ORDER BY expense_date DESC", p.from, p.to) as Exp[];
  const income = await db.all(`SELECT t.transaction_id, c.customer_name, t.package_name, t.type, t.price, t.paid_at FROM transactions t
       JOIN customers c ON c.customer_id=t.customer_id
       WHERE t.payment_status='lunas' AND t.subscription_status!='dibatalkan' AND substr(t.paid_at,1,10) BETWEEN ? AND ?
       ORDER BY t.paid_at DESC`, p.from, p.to) as { transaction_id: string; customer_name: string; package_name: string; type: string; price: number; paid_at: string }[];

  return (
    <>
      <PageHeader
        title="Keuangan"
        subtitle={`Pemasukan, HPP, dan biaya operasional · ${p.label}`}
        actions={
          <form className="flex gap-2">
            <input type="month" name="bulan" defaultValue={p.from.slice(0, 7)} className="input w-auto" />
            <button className="btn-secondary">Tampilkan</button>
          </form>
        }
      />
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Dana Masuk" value={formatRupiah(s.income)} hint={`${s.total_transactions} transaksi lunas`} />
          <StatCard label="HPP" value={formatRupiah(s.hpp)} />
          <StatCard label="Biaya Operasional" value={formatRupiah(s.opex)} />
          <StatCard label={s.profit >= 0 ? "Profit" : "Loss"} value={formatRupiah(s.profit)} tone={s.profit >= 0 ? "good" : "bad"} hint="Dana masuk − HPP − biaya" />
        </div>

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-foreground">HPP (biaya langganan akun Claude)</h2>
              <p className="text-xs text-muted-foreground">Dicatat per akun per bulan — tidak bertambah karena perpanjangan pelanggan.</p>
            </div>
            <Modal trigger="+ Catat HPP" triggerClassName="btn-primary" title="Catat HPP">
              <ActionForm action={saveHppAction}><HppFields today={today} /></ActionForm>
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
                          <Modal trigger="Edit" title="Edit HPP"><ActionForm action={saveHppAction}><HppFields h={h} today={today} /></ActionForm></Modal>
                          <ActionForm action={deleteHppAction} inline className="inline" submitLabel="Hapus" submitClassName="btn-ghost btn-sm text-red-600 dark:text-red-400" confirm="Hapus data HPP ini?">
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

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Biaya operasional lainnya</h2>
            <Modal trigger="+ Catat biaya" triggerClassName="btn-primary" title="Catat biaya operasional">
              <ActionForm action={saveExpenseAction}><ExpenseFields today={today} /></ActionForm>
            </Modal>
          </div>
          <TableWrap>
            {exp.length === 0 ? <Empty>Belum ada biaya operasional pada {p.label}.</Empty> : (
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Kategori</th><th>Keterangan</th><th className="text-right">Nominal</th><th>Aksi</th></tr></thead>
                <tbody>
                  {exp.map((e) => (
                    <tr key={e.expense_id}>
                      <td className="whitespace-nowrap">{formatTanggal(e.expense_date)}</td>
                      <td className="font-medium">{e.category}</td>
                      <td>{e.description || "—"}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(e.amount)}</td>
                      <td>
                        <div className="flex gap-1.5">
                          <Modal trigger="Edit" title="Edit biaya"><ActionForm action={saveExpenseAction}><ExpenseFields e={e} today={today} /></ActionForm></Modal>
                          <ActionForm action={deleteExpenseAction} inline className="inline" submitLabel="Hapus" submitClassName="btn-ghost btn-sm text-red-600 dark:text-red-400" confirm="Hapus biaya ini?">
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

        <section>
          <h2 className="mb-3 font-semibold text-foreground">Pemasukan dari transaksi</h2>
          <TableWrap>
            {income.length === 0 ? <Empty>Belum ada pemasukan pada {p.label}.</Empty> : (
              <table className="table">
                <thead><tr><th>Tgl bayar</th><th>No. transaksi</th><th>Pelanggan</th><th>Paket</th><th className="text-right">Nominal</th></tr></thead>
                <tbody>
                  {income.map((i) => (
                    <tr key={i.transaction_id}>
                      <td className="whitespace-nowrap">{formatTanggal(i.paid_at)}</td>
                      <td className="font-mono text-xs">{i.transaction_id}</td>
                      <td>{i.customer_name}</td>
                      <td>{i.package_name} <span className="text-xs text-muted-foreground/80">({i.type})</span></td>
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

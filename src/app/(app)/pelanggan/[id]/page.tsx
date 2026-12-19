import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { createTransactionAction, updateCustomerAction } from "@/app/actions";
import { activePackages, listTransactions, slotOptions } from "@/lib/queries";
import { listCustomers } from "@/lib/subscription";
import { formatRupiah, formatTanggal, timeJakarta } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { ActionForm, Modal, TransactionFields } from "@/components/client";
import { Empty, PageHeader, StatCard, SubscriptionBadge, TableWrap } from "@/components/ui";
import { TransactionTable } from "@/components/transactions";

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const today = requestToday();
  const customerId = Number(id);
  if (!Number.isInteger(customerId)) notFound();
  // Hanya pelanggan ini (bukan seluruh daftar), dan semua data diambil paralel.
  const [[c], trx, history, logs, overview] = await Promise.all([
    listCustomers(db, today, customerId),
    listTransactions(db, { customerId }, today),
    db.all("SELECT * FROM subscription_history WHERE customer_id=? ORDER BY new_start_date DESC", customerId) as Promise<{
    history_id: number;
    transaction_id: string;
    slot_id: number;
    previous_end_date: string | null;
    new_start_date: string;
    new_end_date: string;
    created_at: string;
  }[]>,
    db.all(`SELECT * FROM audit_logs WHERE (entity='customer' AND entity_id=?) OR (entity='transaction' AND entity_id IN
        (SELECT transaction_id FROM transactions WHERE customer_id=?)) ORDER BY id DESC LIMIT 30`, String(customerId), customerId) as Promise<{ id: number; entity_id: string; action: string; summary: string; created_at: string }[]>,
    slotsOverviewForRequest(today),
  ]);
  if (!c) notFound();
  const opts = await slotOptions(db, today, overview);
  const freeSlots = opts.free;

  return (
    <>
      <Link href="/pelanggan" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">← Pelanggan</Link>
      <PageHeader
        title={c.customer_name}
        subtitle={c.domicile || "Domisili belum diisi"}
        actions={
          <>
            <Modal trigger="Edit data" triggerClassName="btn-secondary" title="Edit pelanggan">
              <ActionForm action={updateCustomerAction}>
                <input type="hidden" name="customer_id" value={c.customer_id} />
                <div>
                  <label className="label">Nama *</label>
                  <input name="customer_name" className="input" defaultValue={c.customer_name} required />
                </div>
                <div>
                  <label className="label">Domisili</label>
                  <input name="domicile" className="input" defaultValue={c.domicile ?? ""} />
                </div>
                <div>
                  <label className="label">Catatan</label>
                  <textarea name="notes" className="input" rows={2} defaultValue={c.notes ?? ""} />
                </div>
              </ActionForm>
            </Modal>
            <Modal trigger={c.status === "belum_ada" ? "Beli paket" : "Perpanjang"} triggerClassName="btn-primary" title={`Perpanjang – ${c.customer_name}`} wide>
              <ActionForm action={createTransactionAction} submitLabel="Simpan perpanjangan">
                <TransactionFields
                  packages={(await activePackages(db))}
                  customers={[{ customer_id: c.customer_id, customer_name: c.customer_name, domicile: c.domicile, status: c.status, slot_id: c.slot_id, slot_label: c.slot_label, end_date: c.end_date }]}
                  slots={opts.slots}
                  accounts={opts.accounts}
                  today={today}
                  now={timeJakarta()}
                  presetCustomerId={c.customer_id}
                />
              </ActionForm>
            </Modal>
          </>
        }
      />
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
          <StatCard label="Status" value={<SubscriptionBadge status={c.status} endsToday={c.ends_today} />} />
          <StatCard label="Slot" value={<span className="text-base">{c.slot_label ?? "—"}</span>} />
          <StatCard label="Berlaku s/d" value={<span className="text-base">{formatTanggal(c.end_date)}</span>} />
          <StatCard label="Total bayar" value={formatRupiah(c.total_spent)} hint={`${c.trx_count} transaksi`} />
        </div>
        {c.notes && <p className="card p-4 text-sm text-muted-foreground">{c.notes}</p>}

        <section>
          <h2 className="mb-3 font-semibold text-foreground">Riwayat transaksi</h2>
          <TransactionTable rows={trx} freeSlots={freeSlots} today={today} showCustomer={false} />
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div>
            <h2 className="mb-3 font-semibold text-foreground">Riwayat masa berlaku</h2>
            <TableWrap>
              {history.length === 0 ? (
                <Empty>Belum ada periode aktif.</Empty>
              ) : (
                <table className="table">
                  <thead>
                    <tr><th>Transaksi</th><th>Slot</th><th>Akhir sebelumnya</th><th>Periode baru</th></tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.history_id}>
                        <td className="font-mono text-xs">{h.transaction_id}</td>
                        <td>Slot {h.slot_id}</td>
                        <td className="whitespace-nowrap">{formatTanggal(h.previous_end_date)}</td>
                        <td className="whitespace-nowrap">{formatTanggal(h.new_start_date)} – {formatTanggal(h.new_end_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </TableWrap>
          </div>
          <div>
            <h2 className="mb-3 font-semibold text-foreground">Log aktivitas</h2>
            <TableWrap>
              {logs.length === 0 ? (
                <Empty>Belum ada aktivitas.</Empty>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {logs.map((l) => (
                    <li key={l.id} className="px-4 py-2.5">
                      <p>{l.summary}</p>
                      <p className="text-xs text-muted-foreground/80">{l.created_at} WIB · {l.entity_id}</p>
                    </li>
                  ))}
                </ul>
              )}
            </TableWrap>
          </div>
        </section>
      </div>
    </>
  );
}

import {
  endSubscriptionAction,
  cancelTransactionAction,
  deleteTransactionAction,
  editTransactionAction,
  payTransactionAction,
} from "@/app/actions";
import { ActionForm, Modal } from "@/components/client";
import { CustomerLink, Empty, PaymentBadge, SubscriptionBadge, TableWrap } from "@/components/ui";
import { effectiveStatus, type Transaction } from "@/lib/subscription";
import { formatRupiah, formatTanggal, timeJakarta, todayJakarta } from "@/lib/time";

export type TrxRow = Transaction & { customer_name: string; account_name?: string | null; slot_label?: string | null };

export type SlotOpt = { slot_id: number; label: string };

export function TransactionActions({ t, freeSlots }: { t: TrxRow; freeSlots: SlotOpt[] }) {
  if (t.subscription_status === "dibatalkan") return <span className="text-xs text-muted-foreground/80">{t.cancel_reason}</span>;
  const unpaid = t.payment_status !== "lunas";
  return (
    <div className="flex flex-nowrap gap-1.5 whitespace-nowrap">
      {unpaid && (
        <Modal trigger="Tandai lunas" triggerClassName="btn-primary btn-sm" title={`Konfirmasi pembayaran ${t.transaction_id}`}>
          <ActionForm action={payTransactionAction} submitLabel="Konfirmasi lunas">
            <input type="hidden" name="transaction_id" value={t.transaction_id} />
            <p className="text-sm text-muted-foreground">
              {t.customer_name} · {t.package_name} · <b>{formatRupiah(t.price)}</b>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Tanggal bayar</label>
                <input name="paid_date" type="date" className="input" defaultValue={todayJakarta()} required />
              </div>
              <div>
                <label className="label">Jam</label>
                <input name="paid_time" type="time" className="input" defaultValue={timeJakarta()} required />
              </div>
            </div>
            <div>
              <label className="label">Slot (untuk pelanggan baru/yang sudah berakhir)</label>
              <select name="slot_id" className="input" defaultValue="">
                <option value="">Otomatis / slot yang sama</option>
                {freeSlots.map((s) => (
                  <option key={s.slot_id} value={s.slot_id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-muted-foreground">
              Jika pelanggan masih aktif, masa baru otomatis disambung setelah tanggal akhir sebelumnya di slot yang sama.
            </p>
          </ActionForm>
        </Modal>
      )}
      <Modal trigger="Edit" title={`Edit ${t.transaction_id}`}>
        <ActionForm action={editTransactionAction}>
          <input type="hidden" name="transaction_id" value={t.transaction_id} />
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="label">Harga (Rp)</label>
              <input name="price" className="input" inputMode="numeric" defaultValue={t.price} required />
            </div>
            <div>
              <label className="label">Tanggal pembelian</label>
              <input name="purchase_date" type="date" className="input" defaultValue={t.purchase_date} required />
            </div>
            <div>
              <label className="label">Jam</label>
              <input name="purchase_time" type="time" className="input" defaultValue={t.purchase_time} required />
            </div>
            {!unpaid && (
              <div className="col-span-2">
                <label className="label">Tanggal berakhir (mulai {formatTanggal(t.start_date)})</label>
                <input name="end_date" type="date" className="input" defaultValue={t.end_date ?? ""} />
              </div>
            )}
            <div className="col-span-2">
              <label className="label">Catatan</label>
              <textarea name="notes" rows={2} className="input" defaultValue={t.notes ?? ""} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Setiap perubahan dicatat di log aktivitas.</p>
        </ActionForm>
      </Modal>
      {!unpaid && t.start_date! <= todayJakarta() && t.end_date! > todayJakarta() && (
        <ActionForm
          action={endSubscriptionAction}
          inline
          className="inline"
          submitLabel="Akhiri sekarang"
          submitClassName="btn-ghost btn-sm text-amber-700 dark:text-amber-400"
          confirm={`Akhiri langganan ${t.customer_name} hari ini? ${t.slot_label ?? "Slot"} akan langsung kosong. Pembayaran tetap tercatat.`}
        >
          <input type="hidden" name="transaction_id" value={t.transaction_id} />
        </ActionForm>
      )}
      <Modal trigger="Batalkan" triggerClassName="btn-ghost btn-sm text-red-600 dark:text-red-400" title={`Batalkan ${t.transaction_id}`}>
        <ActionForm
          action={cancelTransactionAction}
          submitLabel="Batalkan transaksi"
          submitClassName="btn-danger"
          confirm={`Yakin membatalkan transaksi ${t.transaction_id}? Data tetap tersimpan di riwayat.`}
        >
          <input type="hidden" name="transaction_id" value={t.transaction_id} />
          <p className="text-sm text-muted-foreground">
            Transaksi dibatalkan tetap tersimpan di riwayat, tidak dihitung sebagai pemasukan, dan slotnya dibebaskan.
          </p>
          <div>
            <label className="label">Alasan pembatalan *</label>
            <input name="reason" className="input" required />
          </div>
        </ActionForm>
      </Modal>
      {unpaid && (
        <ActionForm
          action={deleteTransactionAction}
          inline
          className="inline"
          submitLabel="Hapus"
          submitClassName="btn-ghost btn-sm text-red-600 dark:text-red-400"
          confirm={`Hapus permanen transaksi belum lunas ${t.transaction_id}?`}
        >
          <input type="hidden" name="transaction_id" value={t.transaction_id} />
        </ActionForm>
      )}
    </div>
  );
}

export function TransactionTable({
  rows,
  freeSlots,
  today,
  showActions = true,
  showCustomer = true,
}: {
  rows: TrxRow[];
  freeSlots: SlotOpt[];
  today: string;
  showActions?: boolean;
  showCustomer?: boolean;
}) {
  if (rows.length === 0)
    return (
      <TableWrap>
        <Empty>Belum ada transaksi.</Empty>
      </TableWrap>
    );
  return (
    <>
    {/* Tampilan kartu untuk HP */}
    <ul className="space-y-3 md:hidden">
      {rows.map((t) => {
        const st = effectiveStatus(t, today);
        return (
          <li key={t.transaction_id} className={`card p-4 ${st === "dibatalkan" ? "opacity-60" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {showCustomer ? (
                  <CustomerLink id={t.customer_id} name={t.customer_name} />
                ) : (
                  <p className="font-medium">{t.package_name}</p>
                )}
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {t.transaction_id} · {t.type === "baru" ? "Baru" : "Perpanjangan"}
                </p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums">{formatRupiah(t.price)}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <PaymentBadge status={t.payment_status} />
              <SubscriptionBadge status={st} endsToday={st === "aktif" && t.end_date === today} />
              {showCustomer && <span className="text-xs text-muted-foreground">{t.package_name}</span>}
              <span className="text-xs text-muted-foreground">· {t.slot_label ?? (t.account_name ? `${t.account_name} · tanpa slot` : "tanpa slot")}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t.start_date ? `${formatTanggal(t.start_date)} – ${formatTanggal(t.end_date)}` : `Dibeli ${formatTanggal(t.purchase_date)} ${t.purchase_time}`}
            </p>
            {showActions && (
              <div className="-mx-1 mt-3 overflow-x-auto border-t pt-3">
                <TransactionActions t={t} freeSlots={freeSlots} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
    <div className="hidden md:block">
    <TableWrap>
        <table className="table">
          <thead>
            <tr>
              <th>No. Transaksi</th>
              {showCustomer && <th>Pelanggan</th>}
              <th>Paket</th>
              <th className="text-right">Harga</th>
              <th>Tgl beli</th>
              <th>Masa berlaku</th>
              <th>Slot</th>
              <th>Pembayaran</th>
              <th>Langganan</th>
              {showActions && <th>Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const st = effectiveStatus(t, today);
              return (
                <tr key={t.transaction_id} className={st === "dibatalkan" ? "opacity-60" : ""}>
                  <td className="whitespace-nowrap font-mono text-xs">
                    {t.transaction_id}
                    <div className="font-sans text-[11px] text-muted-foreground/80">{t.type === "baru" ? "Pembelian baru" : "Perpanjangan"}</div>
                  </td>
                  {showCustomer && (
                    <td>
                      <CustomerLink id={t.customer_id} name={t.customer_name} />
                    </td>
                  )}
                  <td className="whitespace-nowrap">{t.package_name}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(t.price)}</td>
                  <td className="whitespace-nowrap">
                    {formatTanggal(t.purchase_date)}
                    <div className="text-[11px] text-muted-foreground/80">{t.purchase_time} WIB</div>
                  </td>
                  <td className="whitespace-nowrap">
                    {t.start_date ? (
                      <>
                        {formatTanggal(t.start_date)}
                        <div className="text-[11px] text-muted-foreground/80">s/d {formatTanggal(t.end_date)}</div>
                      </>
                    ) : (
                      <span className="text-muted-foreground/80">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{t.slot_label ?? (t.account_name ? <span className="text-muted-foreground">{t.account_name}</span> : "—")}</td>
                  <td>
                    <PaymentBadge status={t.payment_status} />
                  </td>
                  <td>
                    <SubscriptionBadge status={st} endsToday={st === "aktif" && t.end_date === today} />
                  </td>
                  {showActions && (
                    <td>
                      <TransactionActions t={t} freeSlots={freeSlots} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
    </TableWrap>
    </div>
    </>
  );
}

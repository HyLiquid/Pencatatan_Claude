"use client";

// Tombol aksi per transaksi (komponen klien). Formulir di dalam dialog baru dibuat di browser saat
// tombolnya diklik, sehingga server cukup mengirim data baris, bukan 3-4 formulir lengkap per baris.
import {
  endSubscriptionAction,
  cancelTransactionAction,
  deleteTransactionAction,
  editTransactionAction,
  payTransactionAction,
} from "@/app/actions";
import { ActionForm, Modal } from "@/components/client";
import type { Transaction } from "@/lib/subscription";
import { formatRupiah, formatTanggal, timeJakarta } from "@/lib/time";

export type TrxRow = Transaction & { customer_name: string; account_name?: string | null; slot_label?: string | null };

export type SlotOpt = { slot_id: number; label: string };

export function TransactionActions({ t, freeSlots, today }: { t: TrxRow; freeSlots: SlotOpt[]; today: string }) {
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
                <input name="paid_date" type="date" className="input" defaultValue={today} required />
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
      {!unpaid && t.start_date! <= today && t.end_date! > today && (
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


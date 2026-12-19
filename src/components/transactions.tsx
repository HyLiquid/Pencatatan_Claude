import { CustomerLink, Empty, PaymentBadge, SubscriptionBadge, TableWrap } from "@/components/ui";
import { TransactionActions, type SlotOpt, type TrxRow } from "@/components/transaction-actions";
import { effectiveStatus } from "@/lib/subscription";
import { formatRupiah, formatTanggal } from "@/lib/time";

export type { SlotOpt, TrxRow };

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
                <TransactionActions t={t} freeSlots={freeSlots} today={today} />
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
                      <TransactionActions t={t} freeSlots={freeSlots} today={today} />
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

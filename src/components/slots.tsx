import Link from "next/link";
import { ActionForm } from "@/components/client";
import { endSubscriptionAction } from "@/app/actions";
import type { SlotOverview } from "@/lib/subscription";
import { diffDays, formatRentang, formatTanggal } from "@/lib/time";

/** Papan slot: satu baris per akun Claude, satu ubin per slot. */
export function SlotCards({ slots }: { slots: SlotOverview[] }) {
  const groups = [...new Map(slots.map((x) => [x.account_id, x.account_name])).entries()];
  return (
    <div className="space-y-6">
      {groups.map(([id, name]) => {
        const mine = slots.filter((x) => x.account_id === id);
        const used = mine.filter((x) => x.status === "terisi").length;
        return (
          <div key={id}>
            <p className="mb-3 flex items-baseline gap-2 text-sm">
              <span className="font-medium text-foreground">{name}</span>
              <span className="tabular-nums text-faint">
                {used}/{mine.length} terisi
              </span>
            </p>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
              {mine.map((s) => (
                <SlotTile key={s.slot_id} s={s} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Garis masa berlaku (detail khas aplikasi ini): seberapa jauh periode berjalan,
 * dihitung dari tanggal mulai sampai tanggal berakhir terakhir (termasuk perpanjangan).
 */
function TenureLine({ s }: { s: SlotOverview }) {
  const total = Math.max(1, diffDays(s.current_start!, s.final_end!));
  const left = s.days_left ?? 0;
  const done = Math.min(1, Math.max(0, (total - left) / total));
  const tone = left === 0 ? "bg-warn" : left <= 3 ? "bg-warn/70" : "bg-foreground/35";
  return (
    <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.round(done * 100)}%` }} />
    </div>
  );
}

function SlotTile({ s }: { s: SlotOverview }) {
  if (!s.customer_id)
    return (
      <div className="flex min-h-32 flex-col rounded-xl border border-dashed border-input p-3 sm:min-h-36 sm:p-4">
        <p className="flex items-center justify-between text-xs text-faint">
          {s.slot_name}
          <span className="flex items-center gap-1.5 text-ok">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden />
            Kosong
          </span>
        </p>
        <Link href="/transaksi?baru=1" className="mt-auto text-sm text-muted-foreground transition-colors hover:text-foreground">
          Isi slot ini
        </Link>
      </div>
    );

  const endsToday = s.days_left === 0;
  const extended = s.final_end !== s.current_end;
  return (
    <div className={`card flex min-h-32 flex-col p-3 sm:min-h-36 sm:p-4 ${endsToday ? "border-warn/40" : ""}`}>
      <p className="flex items-center justify-between gap-2 text-xs text-faint">
        <span className="truncate">{s.slot_name}</span>
        {endsToday ? (
          <span className="flex items-center gap-1.5 text-warn">
            <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />
            Hari ini
          </span>
        ) : (
          <span className="shrink-0 tabular-nums">{s.days_left} hari lagi</span>
        )}
      </p>
      <Link href={`/pelanggan/${s.customer_id}`} className="mt-2 truncate font-medium sm:mt-3 text-foreground transition-colors hover:text-primary">
        {s.customer_name}
      </Link>
      <p className="mt-0.5 truncate text-xs text-faint">
        {formatRentang(s.current_start, s.current_end)}
        {s.domicile ? ` · ${s.domicile}` : ""}
      </p>
      <div className="mt-auto pt-4">
        <TenureLine s={s} />
        <div className="mt-2 flex min-h-5 items-center justify-between gap-2 text-xs">
          {extended ? (
            <span className="truncate text-info">Diperpanjang s/d {formatTanggal(s.final_end)}</span>
          ) : endsToday ? (
            <span className="truncate text-faint">Bisa diisi pelanggan baru</span>
          ) : (
            <span />
          )}
          {s.status === "terisi" && !extended && s.transaction_id && (
            <ActionForm
              action={endSubscriptionAction}
              inline
              className="shrink-0"
              submitLabel="Akhiri"
              submitClassName="text-xs text-faint transition-colors hover:text-warn disabled:opacity-50"
              confirm={`Akhiri langganan ${s.customer_name} hari ini? ${s.slot_name} akan langsung kosong.`}
            >
              <input type="hidden" name="transaction_id" value={s.transaction_id} />
            </ActionForm>
          )}
        </div>
      </div>
    </div>
  );
}

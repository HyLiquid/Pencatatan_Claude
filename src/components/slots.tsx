import Link from "next/link";
import { SlotBadge } from "@/components/ui";
import { ActionForm } from "@/components/client";
import { endSubscriptionAction } from "@/app/actions";
import type { SlotOverview } from "@/lib/subscription";
import { formatTanggal } from "@/lib/time";

export function SlotCards({ slots }: { slots: SlotOverview[] }) {
  const groups = [...new Map(slots.map((x) => [x.account_id, x.account_name])).entries()];
  return (
    <div className="space-y-5">
      {groups.map(([id, name]) => {
        const mine = slots.filter((x) => x.account_id === id);
        const used = mine.filter((x) => x.status === "terisi").length;
        return (
          <div key={id}>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium">
              {name}
              <span className="text-xs font-normal text-muted-foreground">
                terisi {used}/{mine.length}
              </span>
            </p>
            <SlotGrid slots={mine} />
          </div>
        );
      })}
    </div>
  );
}

function SlotGrid({ slots }: { slots: SlotOverview[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {slots.map((s) => {
        const border =
          s.status === "tersedia" ? "border-l-emerald-500" : s.status === "akan_berakhir" ? "border-l-amber-500" : "border-l-sky-500";
        return (
          <div key={s.slot_id} className={`card border-l-4 p-4 ${border}`}>
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">{s.slot_name}</p>
              <SlotBadge status={s.status} />
            </div>
            {s.customer_id ? (
              <div className="mt-3 space-y-1 text-sm">
                <Link href={`/pelanggan/${s.customer_id}`} className="text-base font-semibold hover:underline">
                  {s.customer_name}
                </Link>
                {s.domicile && <p className="text-xs text-muted-foreground">Domisili: {s.domicile}</p>}
                <p className="text-muted-foreground">
                  {formatTanggal(s.current_start)} – {formatTanggal(s.current_end)}
                </p>
                {s.final_end !== s.current_end && (
                  <p className="text-xs text-sky-700 dark:text-sky-400">Sudah diperpanjang s/d {formatTanggal(s.final_end)}</p>
                )}
                <p className={`text-xs font-medium ${s.days_left === 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                  {s.days_left === 0 ? "Berakhir hari ini — slot sudah bisa dipakai pelanggan baru" : `Sisa ${s.days_left} hari`}
                </p>
                {s.status === "terisi" && s.final_end === s.current_end && s.transaction_id && (
                  <ActionForm
                    action={endSubscriptionAction}
                    inline
                    className="pt-1"
                    submitLabel="Akhiri sekarang"
                    submitClassName="btn-ghost btn-sm px-0 text-amber-700 dark:text-amber-400"
                    confirm={`Akhiri langganan ${s.customer_name} hari ini? ${s.slot_name} akan langsung kosong.`}
                  >
                    <input type="hidden" name="transaction_id" value={s.transaction_id} />
                  </ActionForm>
                )}
              </div>
            ) : (
              <div className="mt-3 text-sm text-muted-foreground">
                <p>Belum ada pelanggan aktif.</p>
                <Link href="/transaksi?baru=1" className="mt-2 inline-block font-medium text-brand hover:underline">
                  + Isi slot ini
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

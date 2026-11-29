import Link from "next/link";
import { SlotBadge } from "@/components/ui";
import type { SlotOverview } from "@/lib/subscription";
import { formatTanggal } from "@/lib/time";

export function SlotCards({ slots }: { slots: SlotOverview[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {slots.map((s) => {
        const border =
          s.status === "tersedia" ? "border-l-emerald-500" : s.status === "akan_berakhir" ? "border-l-amber-500" : "border-l-sky-500";
        return (
          <div key={s.slot_id} className={`card border-l-4 p-4 ${border}`}>
            <div className="flex items-center justify-between">
              <p className="font-semibold text-slate-900">{s.slot_name}</p>
              <SlotBadge status={s.status} />
            </div>
            {s.customer_id ? (
              <div className="mt-3 space-y-1 text-sm">
                <Link href={`/pelanggan/${s.customer_id}`} className="text-base font-semibold hover:underline">
                  {s.customer_name}
                </Link>
                <p className="text-slate-500">
                  {formatTanggal(s.current_start)} – {formatTanggal(s.current_end)}
                </p>
                {s.final_end !== s.current_end && (
                  <p className="text-xs text-sky-700">Sudah diperpanjang s/d {formatTanggal(s.final_end)}</p>
                )}
                <p className={`text-xs font-medium ${s.days_left === 0 ? "text-amber-700" : "text-slate-600"}`}>
                  {s.days_left === 0 ? "Berakhir hari ini" : `Sisa ${s.days_left} hari`}
                </p>
              </div>
            ) : (
              <div className="mt-3 text-sm text-slate-500">
                <p>Belum ada pelanggan aktif.</p>
                <Link href="/transaksi?baru=1" className="mt-2 inline-block font-medium text-orange-700 hover:underline">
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

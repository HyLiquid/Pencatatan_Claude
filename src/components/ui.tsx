import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Lift } from "@/components/glass";
import { Badge as ShadBadge } from "@/components/ui/badge";
import type { EffectiveStatus, SlotStatus } from "@/lib/subscription";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export const GRADIENTS = {
  orange: "from-orange-500 to-pink-500",
  violet: "from-violet-500 to-indigo-500",
  emerald: "from-emerald-500 to-teal-500",
  sky: "from-sky-500 to-blue-600",
} as const;

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  icon: Icon,
  gradient = "orange",
  index = 0,
  trend,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "good" | "bad" | "warn";
  icon?: LucideIcon;
  gradient?: keyof typeof GRADIENTS;
  index?: number;
  /** Tampilkan panah naik/turun (mis. untuk Profit/Loss). */
  trend?: "up" | "down";
}) {
  const color = { default: "text-white", good: "text-emerald-400", bad: "text-rose-400", warn: "text-amber-400" }[tone];
  const Arrow = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : null;
  return (
    <Lift index={index} className="card glass-card-hover h-full p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-medium text-white/60 sm:text-sm">
            {Icon && (
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br shadow-md shadow-black/20 sm:hidden ${GRADIENTS[gradient]}`}>
                <Icon size={14} className="text-white" aria-hidden />
              </span>
            )}
            <span className="truncate">{label}</span>
          </p>
          <p className={`mt-1.5 flex items-center gap-1 text-lg font-bold tabular-nums tracking-tight sm:text-2xl ${color}`}>
            {Arrow && <Arrow size={18} aria-hidden className="shrink-0" />}
            <span className="truncate">{value}</span>
          </p>
          {hint && <p className="mt-0.5 text-xs text-white/40">{hint}</p>}
        </div>
        {Icon && (
          <div className={`hidden shrink-0 rounded-xl bg-gradient-to-br p-3 shadow-lg shadow-black/20 sm:block ${GRADIENTS[gradient]}`}>
            <Icon size={20} className="text-white" aria-hidden />
          </div>
        )}
      </div>
    </Lift>
  );
}

const toneToVariant = { green: "success", red: "danger", amber: "warning", slate: "muted", blue: "info" } as const;

export function Badge({ tone = "slate", children }: { tone?: keyof typeof toneToVariant; children: React.ReactNode }) {
  return <ShadBadge variant={toneToVariant[tone]}>{children}</ShadBadge>;
}

export function SubscriptionBadge({ status, endsToday }: { status: EffectiveStatus | "belum_ada"; endsToday?: boolean }) {
  if (endsToday) return <Badge tone="amber">Berakhir hari ini</Badge>;
  switch (status) {
    case "aktif":
      return <Badge tone="green">Aktif</Badge>;
    case "terjadwal":
      return <Badge tone="blue">Terjadwal</Badge>;
    case "berakhir":
      return <Badge tone="slate">Berakhir</Badge>;
    case "dibatalkan":
      return <Badge tone="red">Dibatalkan</Badge>;
    case "menunggu_pembayaran":
      return <Badge tone="amber">Menunggu bayar</Badge>;
    default:
      return <Badge>Belum ada</Badge>;
  }
}

export function PaymentBadge({ status }: { status: string }) {
  return status === "lunas" ? <Badge tone="green">Lunas</Badge> : <Badge tone="amber">Belum lunas</Badge>;
}

export function SlotBadge({ status }: { status: SlotStatus }) {
  if (status === "tersedia") return <Badge tone="green">Tersedia</Badge>;
  if (status === "akan_berakhir") return <Badge tone="amber">Akan berakhir</Badge>;
  return <Badge tone="blue">Terisi</Badge>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-muted-foreground">{children}</div>;
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export function Field({ label, children, htmlFor }: { label: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

export function CustomerLink({ id, name }: { id: number; name: string }) {
  return (
    <Link href={`/pelanggan/${id}`} className="font-medium text-white hover:text-orange-400 hover:underline">
      {name}
    </Link>
  );
}

export function ExpiryAlert({
  items,
}: {
  items: { slot_id: number; slot_name: string; customer_id: number | null; customer_name: string | null; final_end: string | null }[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="card border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 p-4" role="alert">
      <h2 className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
        <span aria-hidden>⚠️</span> Peringatan Masa Berlaku
      </h2>
      <ul className="mt-2 space-y-2">
        {items.map((i) => (
          <li key={i.slot_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background/70 px-3 py-2 text-sm">
            <div>
              <p>
                <span className="text-muted-foreground">Nama:</span>{" "}
                <Link href={`/pelanggan/${i.customer_id}`} className="font-semibold hover:underline">
                  {i.customer_name}
                </Link>{" "}
                · <span className="text-muted-foreground">{i.slot_name}</span>
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300">Masa berlaku berakhir hari ini · Status: Perlu diperpanjang</p>
            </div>
            <Link href={`/pelanggan/${i.customer_id}`} className="btn-primary btn-sm">
              Perpanjang
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Banyak baris yang ditampilkan dari parameter `?tampil=` (kelipatan `step`, minimal `step`). */
export function shownCount(raw: string | undefined, step: number) {
  const n = Number(raw);
  return Number.isInteger(n) && n > step ? Math.min(n, 100_000) : step;
}

/**
 * Tautan "Tampilkan lebih banyak": halaman hanya merender sebagian baris agar ringan dibuka di HP.
 * `params` = query string halaman saat ini (tanpa `tampil`).
 */
export function ShowMore({ shown, total, step, basePath, params }: { shown: number; total: number; step: number; basePath: string; params: string }) {
  if (total <= shown) return null;
  const href = (n: number) => `${basePath}?${[params, `tampil=${n}`].filter(Boolean).join("&")}`;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
      <span>Menampilkan {shown} dari {total}.</span>
      <a href={href(shown + step)} className="btn-secondary btn-sm">Tampilkan {Math.min(step, total - shown)} lagi</a>
      <a href={href(total)} className="btn-ghost btn-sm">Tampilkan semua</a>
    </div>
  );
}

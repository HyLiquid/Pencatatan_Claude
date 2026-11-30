import Link from "next/link";
import { Badge as ShadBadge } from "@/components/ui/badge";
import type { EffectiveStatus, SlotStatus } from "@/lib/subscription";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "good" | "bad" | "warn";
}) {
  const color = { default: "text-foreground", good: "text-emerald-700 dark:text-emerald-400", bad: "text-red-600 dark:text-red-400", warn: "text-amber-600" }[tone];
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
      <p className={`mt-1.5 text-lg font-semibold tabular-nums tracking-tight sm:text-2xl ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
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
    <Link href={`/pelanggan/${id}`} className="font-medium text-foreground hover:text-brand hover:underline">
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

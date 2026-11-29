import Link from "next/link";
import type { EffectiveStatus, SlotStatus } from "@/lib/subscription";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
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
  const color = { default: "text-slate-900", good: "text-emerald-700", bad: "text-red-600", warn: "text-amber-600" }[tone];
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums sm:text-2xl ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const badgeTone = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
};

export function Badge({ tone = "slate", children }: { tone?: keyof typeof badgeTone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badgeTone[tone]}`}>
      {children}
    </span>
  );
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
  return <div className="px-4 py-10 text-center text-sm text-slate-500">{children}</div>;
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
    <Link href={`/pelanggan/${id}`} className="font-medium text-slate-900 hover:text-orange-700 hover:underline">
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
    <div className="card border-amber-300 bg-amber-50 p-4" role="alert">
      <h2 className="flex items-center gap-2 font-semibold text-amber-900">
        <span aria-hidden>⚠️</span> Peringatan Masa Berlaku
      </h2>
      <ul className="mt-2 space-y-2">
        {items.map((i) => (
          <li key={i.slot_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 px-3 py-2 text-sm">
            <div>
              <p>
                <span className="text-slate-500">Nama:</span>{" "}
                <Link href={`/pelanggan/${i.customer_id}`} className="font-semibold hover:underline">
                  {i.customer_name}
                </Link>{" "}
                · <span className="text-slate-500">{i.slot_name}</span>
              </p>
              <p className="text-xs text-amber-800">Masa berlaku berakhir hari ini · Status: Perlu diperpanjang</p>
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

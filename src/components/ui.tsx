import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { formatRupiah, formatTanggal } from "@/lib/time";
import { Badge as ShadBadge } from "@/components/ui/badge";
import type { EffectiveStatus, SlotStatus } from "@/lib/subscription";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Angka ringkas: label, nilai, keterangan. Tanpa ikon atau hiasan. */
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
  /** @deprecated tidak dipakai lagi */
  icon?: unknown;
  /** @deprecated tidak dipakai lagi */
  gradient?: string;
  /** @deprecated tidak dipakai lagi */
  index?: number;
  /** @deprecated tidak dipakai lagi */
  trend?: "up" | "down";
}) {
  const color = { default: "text-foreground", good: "text-ok", bad: "text-bad", warn: "text-warn" }[tone];
  return (
    <div className="card h-full p-4 sm:p-5">
      <p className="truncate text-sm text-muted-foreground">{label}</p>
      <p className={`mt-2 text-xl font-medium tabular-nums sm:text-2xl ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}

/** Deretan angka dalam satu kartu, dipisah garis rambut (untuk ringkasan slot). */
export function StatStrip({ items }: { items: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "warn" | "good" }[] }) {
  return (
    <div className="card grid grid-cols-2 sm:grid-cols-4">
      {items.map((i, n) => (
        <div
          key={i.label}
          className={`p-4 sm:p-5 ${n % 2 ? "border-l border-border" : ""} ${n > 1 ? "border-t border-border sm:border-t-0" : ""} ${n === 2 ? "sm:border-l" : ""}`}
        >
          <p className="truncate text-sm text-muted-foreground">{i.label}</p>
          <p className={`mt-2 text-2xl font-medium tabular-nums ${i.tone === "warn" ? "text-warn" : i.tone === "good" ? "text-ok" : "text-foreground"}`}>{i.value}</p>
          <p className="mt-1 min-h-4 text-xs text-faint">{i.hint}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Ringkasan kas seperti struk: dana masuk, dikurangi HPP dan biaya, sama dengan profit.
 * Dipakai di Dashboard, Keuangan, dan Laporan.
 */
export function CashSummary({
  title,
  income,
  hpp,
  opex,
  profit,
  note,
  footer,
}: {
  title: string;
  income: number;
  hpp: number;
  opex: number;
  profit: number;
  note?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const rows: [string, number, string][] = [
    ["Dana masuk", income, ""],
    ["HPP", hpp, "−"],
    ["Biaya operasional", opex, "−"],
  ];
  return (
    <div className="card flex h-full flex-col p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted-foreground">{title}</p>
        {note && <p className="text-xs text-faint">{note}</p>}
      </div>
      <p className={`mt-2 text-3xl font-medium tabular-nums tracking-tight ${profit < 0 ? "text-bad" : "text-foreground"}`}>{formatRupiah(profit)}</p>
      <p className="mt-1 text-xs text-faint">{profit < 0 ? "Rugi" : "Profit"} periode ini</p>
      <dl className="mt-4 border-t border-dashed border-border pt-3 text-sm">
        {rows.map(([label, v, sign]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-1">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums text-foreground">
              {sign && <span className="mr-1 text-faint">{sign}</span>}
              {formatRupiah(v)}
            </dd>
          </div>
        ))}
      </dl>
      <Allocation income={income} hpp={hpp} opex={opex} profit={profit} />
      {footer && <div className="mt-auto pt-3 text-xs text-faint">{footer}</div>}
    </div>
  );
}

/** Satu batang terbagi: ke mana dana masuk pergi (HPP, biaya, sisa profit). */
function Allocation({ income, hpp, opex, profit }: { income: number; hpp: number; opex: number; profit: number }) {
  if (income <= 0) return null;
  const pct = (v: number) => Math.max(0, Math.min(100, (v / income) * 100));
  const parts = [
    { label: "HPP", v: pct(hpp), cls: "bg-muted-foreground/45" },
    { label: "Biaya", v: pct(opex), cls: "bg-muted-foreground/75" },
    { label: profit < 0 ? "Rugi" : "Profit", v: profit < 0 ? 0 : pct(profit), cls: "bg-ok/80" },
  ];
  return (
    <div className="mt-4">
      <div className="flex h-1.5 gap-px overflow-hidden rounded-full bg-muted" aria-hidden>
        {parts.map((p) => p.v > 0 && <span key={p.label} className={p.cls} style={{ width: `${p.v}%` }} />)}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-faint">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-sm ${p.cls}`} aria-hidden />
            {p.label} <span className="tabular-nums text-muted-foreground">{Math.round(p.v)}%</span>
          </span>
        ))}
      </p>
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
  return <div className="px-4 py-12 text-center text-sm text-faint">{children}</div>;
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
    <Link href={`/pelanggan/${id}`} className="font-medium text-foreground transition-colors hover:text-primary">
      {name}
    </Link>
  );
}

export function ExpiryAlert({
  items,
}: {
  items: { slot_id: number; slot_name: string; label?: string; customer_id: number | null; customer_name: string | null; final_end: string | null }[];
}) {
  if (items.length === 0) return null;
  return (
    <section className="card overflow-hidden" role="alert">
      <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-medium text-foreground sm:px-5">
        <TriangleAlert size={16} className="text-warn" aria-hidden />
        Berakhir hari ini
        <span className="font-normal tabular-nums text-faint">{items.length}</span>
      </h2>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.slot_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <Link href={`/pelanggan/${i.customer_id}`} className="font-medium text-foreground hover:text-primary">
                {i.customer_name}
              </Link>
              <p className="mt-0.5 text-xs text-faint">
                {i.label ?? i.slot_name} · berakhir {formatTanggal(i.final_end)}
              </p>
            </div>
            <Link href={`/pelanggan/${i.customer_id}`} className="btn-secondary btn-sm">
              Perpanjang
            </Link>
          </li>
        ))}
      </ul>
    </section>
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
      <span className="tabular-nums">Menampilkan {shown} dari {total}</span>
      <a href={href(shown + step)} className="btn-secondary btn-sm">Tampilkan {Math.min(step, total - shown)} lagi</a>
      <a href={href(total)} className="btn-ghost btn-sm">Tampilkan semua</a>
    </div>
  );
}

import Link from "next/link";
import { Plus } from "lucide-react";
import { getDb } from "@/db";
import { listCustomers } from "@/lib/subscription";
import { formatRupiah, formatTanggal } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { CustomerLink, Empty, ExpiryAlert, PageHeader, SubscriptionBadge, TableWrap } from "@/components/ui";

export default async function PelangganPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q = "", status = "" } = await searchParams;
  const db = await getDb();
  const today = requestToday();
  const [customers, overview] = await Promise.all([listCustomers(db, today), slotsOverviewForRequest(today)]);
  const expiring = overview.filter((s) => s.status === "akan_berakhir");
  const rows = customers.filter(
    (c) =>
      (!q || c.customer_name.toLowerCase().includes(q.toLowerCase()) || (c.domicile ?? "").toLowerCase().includes(q.toLowerCase())) &&
      (!status || c.status === status),
  );
  return (
    <>
      <PageHeader
        title="Pelanggan"
        subtitle="Daftar pelanggan beserta masa berlaku langganan"
        actions={<Link href="/transaksi?baru=1" className="btn-primary"><Plus className="h-4 w-4" /> Transaksi baru</Link>}
      />
      <div className="mb-4">
        <ExpiryAlert items={expiring} />
      </div>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Cari nama / domisili" className="input w-full sm:max-w-xs" />
        <select name="status" defaultValue={status} className="input w-auto flex-1 sm:flex-none">
          <option value="">Semua status</option>
          <option value="aktif">Aktif</option>
          <option value="berakhir">Berakhir</option>
          <option value="menunggu_pembayaran">Menunggu bayar</option>
        </select>
        <button className="btn-secondary">Terapkan</button>
      </form>
      <ul className="space-y-3 md:hidden">
        {rows.length === 0 && <li className="card"><Empty>Tidak ada pelanggan.</Empty></li>}
        {rows.map((c) => (
          <li key={c.customer_id} className="card">
            <Link href={`/pelanggan/${c.customer_id}`} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-medium">{c.customer_name}{c.domicile ? <span className="font-normal text-muted-foreground"> · {c.domicile}</span> : null}</p>
                <p className="text-xs text-muted-foreground">
                  {c.slot_label ? `${c.slot_label} · ` : ""}
                  {c.end_date ? `s/d ${formatTanggal(c.end_date)}` : "belum ada periode"} · {c.trx_count} transaksi
                </p>
              </div>
              <SubscriptionBadge status={c.status} endsToday={c.ends_today} />
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
      <TableWrap>
        {rows.length === 0 ? (
          <Empty>Tidak ada pelanggan.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Domisili</th>
                <th>Slot</th>
                <th>Masa berlaku</th>
                <th>Status</th>
                <th className="text-right">Transaksi</th>
                <th className="text-right">Total bayar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.customer_id} className={c.ends_today ? "bg-warn/10" : ""}>
                  <td><CustomerLink id={c.customer_id} name={c.customer_name} /></td>
                  <td className="whitespace-nowrap">{c.domicile || "—"}</td>
                  <td className="whitespace-nowrap">{c.slot_label ?? "—"}</td>
                  <td className="whitespace-nowrap">{c.end_date ? `s/d ${formatTanggal(c.end_date)}` : "—"}</td>
                  <td><SubscriptionBadge status={c.status} endsToday={c.ends_today} /></td>
                  <td className="text-right tabular-nums">{c.trx_count}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatRupiah(c.total_spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableWrap>
      </div>
    </>
  );
}

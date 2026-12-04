import { getDb } from "@/db";
import { createTransactionAction } from "@/app/actions";
import { activePackages, listTransactions, slotOptions } from "@/lib/queries";
import { listCustomers } from "@/lib/subscription";
import { timeJakarta, todayJakarta } from "@/lib/time";
import { ActionForm, TransactionFields } from "@/components/client";
import { PageHeader } from "@/components/ui";
import { TransactionTable } from "@/components/transactions";

export default async function TransaksiPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "semua" } = await searchParams;
  const db = await getDb();
  const today = todayJakarta();
  const opts = await slotOptions(db, today);
  const freeSlots = opts.free;
  const customers = (await listCustomers(db, today));
  const packages = (await activePackages(db));
  const status = tab === "belum_lunas" ? "belum_lunas" : tab === "aktif" ? "aktif" : undefined;
  const rows = (await listTransactions(db, { status, limit: 200 }, today));
  const pendingCount = (await listTransactions(db, { status: "belum_lunas" }, today)).length;

  return (
    <>
      <PageHeader title="Transaksi" subtitle="Catat pembelian baru, perpanjangan, dan konfirmasi pembayaran" />
      <div className="grid gap-6 2xl:grid-cols-[440px_1fr]">
        <section className="card h-fit max-w-3xl p-5">
          <h2 className="mb-1 font-semibold text-foreground">Transaksi baru</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Slot kosong:{" "}
            {opts.accounts.map((a) => `${a.account_name} ${a.free}/${a.total}`).join(" · ") || "belum ada akun"}
          </p>
          {packages.length === 0 ? (
            <p className="text-sm text-red-600 dark:text-red-400">Belum ada paket aktif. Tambahkan di menu Pengaturan.</p>
          ) : (
            <ActionForm action={createTransactionAction} submitLabel="Simpan transaksi" submitClassName="btn-primary w-full" resetOnSuccess inline>
              <TransactionFields
                packages={packages}
                customers={customers.map((c) => ({
                  customer_id: c.customer_id,
                  customer_name: c.customer_name,
                  phone_number: c.phone_number,
                  status: c.status,
                  slot_id: c.slot_id,
                  slot_label: c.slot_label,
                  end_date: c.end_date,
                }))}
                slots={opts.slots}
                accounts={opts.accounts}
                today={today}
                now={timeJakarta()}
              />
            </ActionForm>
          )}
        </section>
        <section className="min-w-0">
          <div className="mb-3 flex gap-1 rounded-lg bg-muted p-1 text-sm sm:w-fit">
            {[
              ["semua", "Semua"],
              ["belum_lunas", `Belum lunas${pendingCount ? ` (${pendingCount})` : ""}`],
              ["aktif", "Aktif"],
            ].map(([k, l]) => (
              <a key={k} href={`/transaksi?tab=${k}`} className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-center font-medium ${tab === k ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
                {l}
              </a>
            ))}
          </div>
          <TransactionTable rows={rows} freeSlots={freeSlots} today={today} />
        </section>
      </div>
    </>
  );
}

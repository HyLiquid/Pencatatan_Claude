import { getDb } from "@/db";
import { getSlotsOverview } from "@/lib/subscription";
import { formatTanggal, todayJakarta } from "@/lib/time";
import { PageHeader } from "@/components/ui";
import { SlotCards } from "@/components/slots";
import { TransactionTable, type TrxRow } from "@/components/transactions";

export default async function SlotPage() {
  const db = await getDb();
  const today = todayJakarta();
  const slots = (await getSlotsOverview(db, today));
  const upcoming = await db.all(`SELECT t.*, c.customer_name FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
       WHERE t.payment_status='lunas' AND t.subscription_status!='dibatalkan' AND t.end_date >= ?
       ORDER BY t.slot_id, t.start_date`, today) as TrxRow[];
  return (
    <>
      <PageHeader title="Manajemen Slot" subtitle={`Kapasitas tetap 3 slot · status per ${formatTanggal(today)}`} />
      <div className="space-y-6">
        <SlotCards slots={slots} />
        <div className="card grid gap-2 p-4 text-sm text-muted-foreground sm:grid-cols-3">
          <p><b className="text-emerald-700 dark:text-emerald-400">Tersedia</b> — tidak ada pelanggan aktif, bisa diisi pelanggan baru.</p>
          <p><b className="text-sky-700 dark:text-sky-400">Terisi</b> — sedang digunakan pelanggan aktif (termasuk perpanjangan terjadwal).</p>
          <p><b className="text-amber-700 dark:text-amber-400">Akan berakhir</b> — pelanggan berakhir hari ini; slot sudah bisa diisi pelanggan baru. Tombol <i>Akhiri sekarang</i> mengosongkan slot lebih awal.</p>
        </div>
        <section>
          <h2 className="mb-3 font-semibold text-foreground">Periode aktif & terjadwal per slot</h2>
          <TransactionTable rows={upcoming} freeSlots={[]} today={today} showActions={false} />
        </section>
      </div>
    </>
  );
}

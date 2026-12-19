import { getDb } from "@/db";
import { saveAccountAction } from "@/app/actions";
import { listTransactions } from "@/lib/queries";
import { listAccounts, type Account } from "@/lib/subscription";
import { formatTanggal } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { ActionForm, Modal } from "@/components/client";
import { PageHeader, TableWrap } from "@/components/ui";
import { SlotCards } from "@/components/slots";
import { TransactionTable } from "@/components/transactions";

function AccountFields({ a }: { a?: Account }) {
  return (
    <>
      {a && <input type="hidden" name="account_id" value={a.account_id} />}
      <div>
        <label className="label" htmlFor={`an-${a?.account_id ?? "new"}`}>Nama akun *</label>
        <input id={`an-${a?.account_id ?? "new"}`} name="account_name" className="input" defaultValue={a?.account_name} placeholder="mis. Akun 5 User" required />
      </div>
      <div>
        <label className="label" htmlFor={`ac-${a?.account_id ?? "new"}`}>Jumlah slot (user) *</label>
        <input id={`ac-${a?.account_id ?? "new"}`} name="capacity" type="number" min={1} max={50} className="input" defaultValue={a?.capacity ?? 5} required />
        <p className="mt-1 text-xs text-muted-foreground">
          Mengurangi slot hanya bisa untuk slot yang sedang kosong. Riwayat transaksi tidak hilang.
        </p>
      </div>
      <div>
        <label className="label" htmlFor={`ao-${a?.account_id ?? "new"}`}>Catatan</label>
        <input id={`ao-${a?.account_id ?? "new"}`} name="notes" className="input" defaultValue={a?.notes ?? ""} placeholder="mis. email akun / tanggal tagihan" />
      </div>
    </>
  );
}

export default async function SlotPage() {
  const db = await getDb();
  const today = requestToday();
  const [slots, accounts, aktif] = await Promise.all([
    slotsOverviewForRequest(today),
    listAccounts(db),
    listTransactions(db, { status: "aktif" }, today),
  ]);
  const upcoming = aktif.sort(
    (x, y) => (x.account_id ?? 0) - (y.account_id ?? 0) || (x.slot_id ?? 0) - (y.slot_id ?? 0) || (x.start_date ?? "").localeCompare(y.start_date ?? ""),
  );
  const used = slots.filter((s) => s.status === "terisi").length;

  return (
    <>
      <PageHeader
        title="Manajemen Slot"
        subtitle={`${accounts.length} akun · ${slots.length} slot · terisi ${used} · status per ${formatTanggal(today)}`}
        actions={
          <Modal trigger="+ Tambah akun" triggerClassName="btn-primary" title="Tambah akun Claude">
            <ActionForm action={saveAccountAction} submitLabel="Tambah akun">
              <AccountFields />
            </ActionForm>
          </Modal>
        }
      />
      <div className="space-y-6">
        <section className="space-y-3">
          <h2 className="font-semibold">Akun Claude</h2>
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>Akun</th>
                  <th className="text-right">Slot</th>
                  <th className="text-right">Terisi</th>
                  <th>Catatan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => {
                  const mine = slots.filter((s) => s.account_id === a.account_id);
                  return (
                    <tr key={a.account_id}>
                      <td className="font-medium">{a.account_name}</td>
                      <td className="text-right tabular-nums">{mine.length}</td>
                      <td className="text-right tabular-nums">{mine.filter((s) => s.status === "terisi").length}</td>
                      <td className="text-muted-foreground">{a.notes || "—"}</td>
                      <td>
                        <Modal trigger="Ubah" title={`Ubah ${a.account_name}`}>
                          <ActionForm action={saveAccountAction}>
                            <AccountFields a={a} />
                          </ActionForm>
                        </Modal>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </section>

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

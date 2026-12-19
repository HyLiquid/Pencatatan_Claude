import { getDb } from "@/db";
import { listSlots } from "@/lib/subscription";
import { changePasswordAction, renameSlotAction, savePackageAction } from "@/app/actions";
import { formatDurasi, formatRupiah } from "@/lib/time";
import { ActionForm, Modal } from "@/components/client";
import { Badge, PageHeader, TableWrap } from "@/components/ui";

type Pkg = { id: number; name: string; duration_months: number; duration_days: number; price: number; is_active: number };

function unitOf(p?: Pkg): { value: number; unit: string } {
  if (!p) return { value: 1, unit: "hari" };
  if (p.duration_months > 0) return { value: p.duration_months, unit: "bulan" };
  if (p.duration_days % 7 === 0) return { value: p.duration_days / 7, unit: "minggu" };
  return { value: p.duration_days, unit: "hari" };
}

function PackageFields({ p }: { p?: Pkg }) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div>
        <label className="label">Nama paket *</label>
        <input name="name" className="input" defaultValue={p?.name} placeholder="mis. 1 Bulan" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Durasi *</label>
          <div className="flex gap-2">
            <input name="duration_value" type="number" min={1} max={365} className="input" defaultValue={unitOf(p).value} required />
            <select name="duration_unit" className="input" defaultValue={unitOf(p).unit}>
              <option value="hari">hari</option>
              <option value="minggu">minggu</option>
              <option value="bulan">bulan</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label">Harga (Rp) *</label>
          <input name="price" className="input" inputMode="numeric" defaultValue={p?.price} required />
        </div>
      </div>
      {p && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_active" defaultChecked={!!p.is_active} /> Paket aktif (muncul di form transaksi)
        </label>
      )}
    </>
  );
}

export default async function PengaturanPage({ searchParams }: { searchParams: Promise<{ wajib_ganti?: string }> }) {
  const { wajib_ganti } = await searchParams;
  const db = await getDb();
  const [packages, slots, logs] = await Promise.all([
    db.all<Pkg>("SELECT * FROM packages ORDER BY duration_months * 31 + duration_days"),
    listSlots(db),
    db.all<{ id: number; entity: string; entity_id: string; action: string; summary: string; created_at: string }>(
      "SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50",
    ),
  ]);

  return (
    <>
      <PageHeader title="Pengaturan" subtitle="Paket, slot, keamanan, dan backup data" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Paket langganan</h2>
            <Modal trigger="+ Tambah paket" triggerClassName="btn-primary" title="Tambah paket">
              <ActionForm action={savePackageAction}><PackageFields /></ActionForm>
            </Modal>
          </div>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Nama</th><th>Durasi</th><th className="text-right">Harga</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {packages.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{p.name}</td>
                    <td>{formatDurasi(p.duration_months, p.duration_days)}</td>
                    <td className="text-right tabular-nums">{formatRupiah(p.price)}</td>
                    <td>{p.is_active ? <Badge tone="green">Aktif</Badge> : <Badge>Nonaktif</Badge>}</td>
                    <td>
                      <Modal trigger="Edit" title={`Edit paket ${p.name}`}>
                        <ActionForm action={savePackageAction}><PackageFields p={p} /></ActionForm>
                      </Modal>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="text-xs text-muted-foreground">Harga di sini adalah harga normal; saat input transaksi harga bisa diubah untuk diskon. Perubahan paket tidak mengubah transaksi lama (nama, durasi, dan harga disimpan per transaksi).</p>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold text-foreground">Nama slot</h2>
          <p className="text-xs text-muted-foreground">
            Tambah/kurangi slot dan akun di menu <a href="/slot" className="underline">Manajemen Slot</a>.
          </p>
          {slots.map((s) => (
            <ActionForm key={s.slot_id} action={renameSlotAction} inline className="flex items-center gap-2" submitLabel="Simpan" submitClassName="btn-secondary">
              <input type="hidden" name="slot_id" value={s.slot_id} />
              <span className="w-28 shrink-0 truncate text-xs text-muted-foreground">{s.account_name}</span>
              <input name="slot_name" className="input" defaultValue={s.slot_name} aria-label={`Nama ${s.label}`} required />
            </ActionForm>
          ))}
        </section>

        <section id="password" className={`card p-5 ${wajib_ganti ? "order-first border-red-500 ring-2 ring-red-500/30 lg:col-span-2" : ""}`}>
          <h2 className="mb-3 font-semibold text-foreground">Ganti password</h2>
          {wajib_ganti && (
            <p role="alert" className="mb-3 rounded-md border border-red-600/30 bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/15 dark:text-red-400">
              <b>Segera ganti password.</b> Password yang Anda pakai terlalu lemah atau masih password bawaan (mis. admin123),
              sehingga mudah ditebak orang lain.
            </p>
          )}
          <ActionForm action={changePasswordAction} inline resetOnSuccess>
            <input name="current" type="password" className="input" placeholder="Password lama" autoComplete="current-password" required />
            <input name="next" type="password" className="input" placeholder="Password baru (min. 8 karakter, bukan admin123)" autoComplete="new-password" required />
            <input name="confirm" type="password" className="input" placeholder="Ulangi password baru" autoComplete="new-password" required />
          </ActionForm>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold text-foreground">Backup data</h2>
          <p className="text-sm text-muted-foreground">
            Unduh salinan lengkap seluruh data (pelanggan, transaksi, HPP, biaya, log) dalam format JSON secara berkala.
            Database Turso juga menyimpan cadangan otomatis di dashboard Turso.
          </p>
          <a href="/api/backup" className="btn-primary">Unduh backup (JSON)</a>
          <p className="text-xs text-muted-foreground">Dari komputer: <code>npm run backup</code> menyimpan file ke <code>data/backups/</code>.</p>
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold text-foreground">Log aktivitas terbaru</h2>
          <TableWrap>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto text-sm">
              {logs.map((l) => (
                <li key={l.id} className="px-4 py-2">
                  <p>{l.summary}</p>
                  <p className="text-xs text-muted-foreground/80">{l.created_at} WIB · {l.entity} {l.entity_id} · {l.action}</p>
                </li>
              ))}
            </ul>
          </TableWrap>
        </section>
      </div>
    </>
  );
}

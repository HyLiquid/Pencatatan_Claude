import { getDb } from "@/db";
import { changePasswordAction, renameSlotAction, savePackageAction } from "@/app/actions";
import { formatRupiah } from "@/lib/time";
import { ActionForm, Modal } from "@/components/client";
import { Badge, PageHeader, TableWrap } from "@/components/ui";

type Pkg = { id: number; name: string; duration_months: number; price: number; is_active: number };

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
          <label className="label">Durasi (bulan) *</label>
          <input name="duration_months" type="number" min={1} max={36} className="input" defaultValue={p?.duration_months ?? 1} required />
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

export default function PengaturanPage() {
  const db = getDb();
  const packages = db.prepare("SELECT * FROM packages ORDER BY duration_months").all() as Pkg[];
  const slots = db.prepare("SELECT * FROM slots ORDER BY slot_id").all() as { slot_id: number; slot_name: string }[];
  const logs = db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50").all() as {
    id: number; entity: string; entity_id: string; action: string; summary: string; created_at: string;
  }[];

  return (
    <>
      <PageHeader title="Pengaturan" subtitle="Paket, slot, keamanan, dan backup data" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Paket langganan</h2>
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
                    <td>{p.duration_months} bulan</td>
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
          <p className="text-xs text-slate-500">Perubahan harga tidak mengubah transaksi lama (nama, durasi, dan harga disimpan per transaksi).</p>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold text-slate-900">Nama slot</h2>
          <p className="text-xs text-slate-500">Kapasitas tetap 3 slot dan tidak dapat ditambah.</p>
          {slots.map((s) => (
            <ActionForm key={s.slot_id} action={renameSlotAction} inline className="flex gap-2" submitLabel="Simpan" submitClassName="btn-secondary">
              <input type="hidden" name="slot_id" value={s.slot_id} />
              <input name="slot_name" className="input" defaultValue={s.slot_name} aria-label={`Nama slot ${s.slot_id}`} required />
            </ActionForm>
          ))}
        </section>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold text-slate-900">Ganti password</h2>
          <ActionForm action={changePasswordAction} inline resetOnSuccess>
            <input name="current" type="password" className="input" placeholder="Password lama" autoComplete="current-password" required />
            <input name="next" type="password" className="input" placeholder="Password baru (min. 6 karakter)" autoComplete="new-password" required />
            <input name="confirm" type="password" className="input" placeholder="Ulangi password baru" autoComplete="new-password" required />
          </ActionForm>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-semibold text-slate-900">Backup data</h2>
          <p className="text-sm text-slate-600">
            Unduh salinan lengkap database secara berkala. File <code>.db</code> dapat dipulihkan dengan menggantikan
            <code> data/app.db</code>; file JSON berguna untuk arsip atau migrasi.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href="/api/backup?format=db" className="btn-primary">Unduh backup (.db)</a>
            <a href="/api/backup?format=json" className="btn-secondary">Unduh JSON</a>
          </div>
          <p className="text-xs text-slate-500">Backup otomatis di server: jadwalkan <code>npm run backup</code> (cron) — lihat README.</p>
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold text-slate-900">Log aktivitas terbaru</h2>
          <TableWrap>
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto text-sm">
              {logs.map((l) => (
                <li key={l.id} className="px-4 py-2">
                  <p>{l.summary}</p>
                  <p className="text-xs text-slate-400">{l.created_at} WIB · {l.entity} {l.entity_id} · {l.action}</p>
                </li>
              ))}
            </ul>
          </TableWrap>
        </section>
      </div>
    </>
  );
}

import { getDb } from "@/db";
import { importAction } from "@/app/actions";
import { formatDurasi, formatRupiah } from "@/lib/time";
import { ActionForm } from "@/components/client";
import { PageHeader, TableWrap } from "@/components/ui";

export default async function ImportPage() {
  const db = await getDb();
  const pkgs = await db.all<{ name: string; duration_months: number; duration_days: number; price: number }>(
    "SELECT name, duration_months, duration_days, price FROM packages WHERE is_active=1 ORDER BY duration_months * 31 + duration_days",
  );
  return (
    <>
      <PageHeader title="Import Data" subtitle="Masukkan transaksi lama (sebelum ada sistem) sekaligus dari file CSV / Excel" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4 p-5">
          <h2 className="font-semibold text-foreground">1. Siapkan file</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              Unduh <a href="/api/import-template" className="font-medium text-brand hover:underline">template CSV</a>, buka di Excel /
              Google Sheets.
            </li>
            <li>Isi satu baris per transaksi (pembelian pertama dan setiap perpanjangan dibuat baris terpisah).</li>
            <li>
              Simpan sebagai <b>CSV</b> (Excel: <i>File → Save As → CSV UTF-8</i>), lalu upload di sebelah kanan.
            </li>
          </ol>
          <TableWrap>
            <table className="table">
              <thead>
                <tr><th>Kolom</th><th>Isi</th></tr>
              </thead>
              <tbody>
                <tr><td className="font-mono text-xs">nama *</td><td>Nama pelanggan. Nama yang sama dianggap pelanggan yang sama.</td></tr>
                <tr><td className="font-mono text-xs">domisili</td><td>Opsional, mis. Medan.</td></tr>
                <tr><td className="font-mono text-xs">akun</td><td>Akun Claude: tulis <code>3</code> / <code>5</code> (jumlah user) atau nama akun, mis. <code>Akun 5 User</code>. Kosong = slot kosong di akun mana saja.</td></tr>
                <tr><td className="font-mono text-xs">paket *</td><td>Nama paket (lihat bawah) atau durasi, mis. <code>5 hari</code>, <code>2 minggu</code>.</td></tr>
                <tr><td className="font-mono text-xs">harga *</td><td>Harga yang benar-benar dibayar (setelah diskon), mis. <code>70000</code>.</td></tr>
                <tr><td className="font-mono text-xs">tanggal_mulai *</td><td><code>2026-11-15</code> atau <code>15/11/2026</code>. Dipakai juga sebagai tanggal bayar.</td></tr>
                <tr><td className="font-mono text-xs">tanggal_berakhir</td><td>Opsional. Kosong = dihitung otomatis dari paket.</td></tr>
                <tr><td className="font-mono text-xs">slot</td><td>Opsional, nomor slot di akun tersebut (mis. 2). Kosong = otomatis.</td></tr>
                <tr><td className="font-mono text-xs">catatan</td><td>Opsional.</td></tr>
              </tbody>
            </table>
          </TableWrap>
          <div className="text-sm">
            <p className="mb-1 font-medium text-foreground">Paket yang dikenali:</p>
            <ul className="flex flex-wrap gap-1.5">
              {pkgs.map((p) => (
                <li key={p.name} className="rounded-md bg-muted px-2 py-0.5 text-xs">
                  {p.name} ({formatDurasi(p.duration_months, p.duration_days)}, {formatRupiah(p.price)})
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="card h-fit space-y-4 p-5">
          <h2 className="font-semibold text-foreground">2. Upload</h2>
          <ActionForm action={importAction} inline persistResult resetOnSuccess submitLabel="Import transaksi">
            <div>
              <label className="label" htmlFor="file">File CSV</label>
              <input id="file" name="file" type="file" accept=".csv,text/csv" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="csv_text">…atau tempel isi CSV di sini</label>
              <textarea
                id="csv_text"
                name="csv_text"
                rows={6}
                className="input font-mono text-xs"
                placeholder={"nama,domisili,akun,paket,harga,tanggal_mulai,tanggal_berakhir,slot,catatan\nAndi,Medan,5,1 bulan,200000,22/11/2026,,,"}
              />
            </div>
            <p className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Transaksi yang <b>sudah berakhir</b> cukup dicatat (masuk riwayat & laporan) dan <b>tidak memakai slot</b>.
              Transaksi yang masih berjalan akan otomatis mendapat slot kosong. Hasil bisa dicek di menu Riwayat Pembelian.
            </p>
          </ActionForm>
        </section>
      </div>
    </>
  );
}

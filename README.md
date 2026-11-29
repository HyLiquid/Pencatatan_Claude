# Claude Sharing Management System

Dashboard web untuk mengelola transaksi pelanggan, 3 slot, masa berlaku langganan, HPP, biaya operasional, dan laporan keuangan usaha Claude Sharing.

**Stack:** Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind CSS · SQLite (`better-sqlite3`) · Zona waktu Asia/Jakarta.

## Menjalankan

```bash
npm install
cp .env.example .env      # ubah AUTH_SECRET & ADMIN_PASSWORD
npm run build
npm start                 # http://localhost:3000
```

Mode pengembangan: `npm run dev`. Database dibuat otomatis di `data/app.db` saat pertama dijalankan, berisi 3 slot, paket default (1/2/3 bulan), dan akun pemilik dari `.env` (default `admin` / `admin123` — segera ganti di menu Pengaturan).

> Cookie login memakai flag `Secure` di mode produksi, jadi akses lewat HTTPS. Untuk uji coba lokal tanpa HTTPS jalankan dengan `INSECURE_COOKIE=1`.

## Menu

| Menu | Fungsi |
|---|---|
| Dashboard | Slot terisi/tersedia, pelanggan aktif, dana masuk, HPP, biaya, profit/loss bulan berjalan, peringatan masa berlaku hari ini |
| Transaksi | Input pembelian baru / perpanjangan, tandai lunas, edit, batalkan, hapus (khusus belum lunas) |
| Pelanggan | Daftar & detail pelanggan, riwayat masa berlaku, log aktivitas, tombol perpanjang |
| Manajemen Slot | Status 3 slot (Tersedia / Terisi / Akan Berakhir) dan periode terjadwal |
| Riwayat Pembelian | Semua transaksi dengan filter nama, tanggal, paket, status, slot + ekspor CSV/Excel |
| Keuangan | HPP per akun per bulan, biaya operasional, pemasukan |
| Laporan | Harian / mingguan / bulanan / tahunan / rentang khusus + ekspor CSV/Excel |
| Pengaturan | Paket & harga, nama slot, ganti password, unduh backup, log aktivitas |

## Aturan bisnis yang diterapkan

- Tepat 3 slot; satu slot hanya untuk satu pelanggan aktif. Transaksi pelanggan yang tidak sedang aktif ditolak jika 3 slot terisi.
- Transaksi **belum lunas** tidak menempati slot dan belum punya masa berlaku. Masa berlaku dihitung saat pembayaran dikonfirmasi.
- Masa berlaku: mulai tanggal X, berakhir sehari sebelum tanggal yang sama di bulan berikutnya (1 Des → 31 Des; 31 Okt → 30 Nov).
- **Perpanjangan** sebelum habis: periode baru dimulai sehari setelah tanggal akhir sebelumnya di slot yang sama. Setelah habis: dimulai dari tanggal pembayaran. Setiap perpanjangan adalah transaksi baru + baris `subscription_history`; periode lama tidak diubah.
- Status aktif/berakhir dihitung dari tanggal hari ini (WIB), jadi dashboard dan notifikasi selalu terkini tanpa cron.
- Pembatalan menyimpan alasan, transaksi tetap ada di riwayat dan slot dibebaskan. Transaksi lunas tidak bisa dihapus.
- Dana masuk = transaksi lunas berdasarkan tanggal bayar. HPP dicatat per akun per bulan (unik), tidak terpengaruh perpanjangan. Profit/Loss = Dana Masuk − HPP − Biaya Operasional.
- Semua perubahan (buat, bayar, edit, batal, hapus) tercatat di `audit_logs`.

## Backup

- Dari aplikasi: **Pengaturan → Unduh backup (.db / JSON)**.
- Di server: `npm run backup` menyimpan salinan ke `data/backups/` (menyimpan 30 terbaru; atur `BACKUP_DIR`, `BACKUP_KEEP`). Contoh cron harian pukul 01.00:
  ```
  0 1 * * * cd /path/claude-sharing && npm run backup
  ```
- Pemulihan: hentikan aplikasi, ganti `data/app.db` dengan file backup, jalankan lagi.

## Pengujian

```bash
npm test          # unit test aturan bisnis (slot, masa berlaku, perpanjangan, keuangan)
npm run typecheck
```

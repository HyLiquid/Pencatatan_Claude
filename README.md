# Claude Sharing Management System

Dashboard web untuk mengelola transaksi pelanggan, 3 slot, masa berlaku langganan, HPP, biaya operasional, dan laporan keuangan usaha Claude Sharing.

**Stack:** Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind CSS · libSQL/Turso (SQLite) · Zona waktu Asia/Jakarta.

## Deploy gratis: Vercel + Turso

1. **Buat database Turso** di https://turso.tech (login dengan GitHub) → *Create Database*.
   Salin **Database URL** (`libsql://...turso.io`) dan buat **token** (*Generate Token*).
2. **Import proyek di Vercel**: https://vercel.com/new → pilih repo `Pencatatan_Claude`.
3. Sebelum *Deploy*, buka **Environment Variables** dan isi:

   | Nama | Isi |
   |---|---|
   | `TURSO_DATABASE_URL` | URL database dari Turso |
   | `TURSO_AUTH_TOKEN` | token dari Turso |
   | `AUTH_SECRET` | string acak panjang (min. 32 karakter) |
   | `ADMIN_USERNAME` | username login |
   | `ADMIN_PASSWORD` | password login awal |

4. Klik **Deploy**. Tabel dan akun admin dibuat otomatis saat halaman pertama dibuka.

Setiap `git push` ke GitHub akan otomatis di-deploy ulang oleh Vercel.

## Menjalankan di komputer sendiri

```bash
npm install
cp .env.example .env      # ubah AUTH_SECRET & ADMIN_PASSWORD
npm run build
npm start                 # http://localhost:3000
```

Mode pengembangan: `npm run dev`. Jika `TURSO_DATABASE_URL` kosong, database dibuat otomatis di `data/app.db`, berisi 3 slot, paket default (1/2/3 bulan), dan akun pemilik dari `.env` (default `admin` / `admin123` — segera ganti di menu Pengaturan).

> Cookie login memakai flag `Secure` di mode produksi, jadi akses lewat HTTPS. Untuk uji coba lokal tanpa HTTPS jalankan dengan `INSECURE_COOKIE=1`.

## Tampilan & keamanan

- Tema dan komponen dasar diadaptasi dari [shadcn/ui](https://github.com/shadcn-ui/ui) (MIT): `src/components/ui/*`, token warna di `src/app/globals.css`. Mode gelap mengikuti pengaturan HP/komputer.
- HP (Android/iOS): navigasi bawah, dialog berupa *bottom sheet*, tabel menjadi kartu, aman untuk notch iPhone. Bisa dipasang ke layar utama (Chrome: *Tambahkan ke layar utama*; Safari: *Bagikan → Tambahkan ke Layar Utama*).
- Login dikunci 15 menit setelah 5 kali salah password (per username dan per IP); setiap login berhasil/gagal tercatat di log aktivitas.
- Di produksi tidak ada kunci/password bawaan: `AUTH_SECRET` (min. 32 karakter) dan `ADMIN_PASSWORD` wajib diisi. Password lemah wajib diganti setelah login (min. 8 karakter).
- `/api/health` tanpa login hanya menjawab `{"ok": true/false}`; detail diagnosis hanya untuk pemilik yang sudah login.
- Keluar otomatis setelah `SESSION_IDLE_MINUTES` menit (default 30) tanpa aktivitas; peringatan muncul 1 menit sebelumnya. Sesi di server juga kedaluwarsa dengan batas yang sama.

## Menu

| Menu | Fungsi |
|---|---|
| Dashboard | Slot terisi/tersedia, pelanggan aktif, dana masuk, HPP, biaya, profit/loss bulan berjalan, peringatan masa berlaku hari ini |
| Transaksi | Input pembelian baru / perpanjangan, tandai lunas, edit, batalkan, hapus (khusus belum lunas) |
| Pelanggan | Daftar & detail pelanggan, riwayat masa berlaku, log aktivitas, tombol perpanjang |
| Manajemen Slot | Kelola akun Claude (mis. Akun 3 User, Akun 5 User), tambah/kurangi slot per akun, status setiap slot |
| Riwayat Pembelian | Semua transaksi dengan filter nama, tanggal, paket, status, slot + ekspor CSV/Excel |
| Keuangan | HPP per akun per bulan, biaya operasional, pemasukan |
| Laporan | Harian / mingguan / bulanan / tahunan / rentang khusus + ekspor CSV/Excel |
| Import Data | Masukkan transaksi lama sekaligus dari file CSV (template tersedia) |
| Pengaturan | Paket (hari/minggu/bulan) & harga normal, nama slot, ganti password, unduh backup, log aktivitas |

## Aturan bisnis yang diterapkan

- Beberapa akun Claude, masing-masing dengan jumlah slot sendiri (mis. 3 dan 5); satu slot hanya untuk satu pelanggan aktif. Transaksi ditolak jika semua slot (di akun yang dipilih) masih terisi.
- Transaksi **belum lunas** tidak menempati slot dan belum punya masa berlaku. Masa berlaku dihitung saat pembayaran dikonfirmasi.
- Durasi & harga diisi manual per transaksi (angka + hari/minggu/bulan); paket di Pengaturan hanya tombol isi cepat. Masa berlaku berakhir di tanggal yang sama setelah durasi (1 Hari: 29→30 Nov, 1 Bulan: 29 Nov→29 Des). Pada hari berakhir, slot sudah bisa dipakai pelanggan baru; tombol *Akhiri sekarang* mengosongkan slot lebih awal.
- Transaksi lama: centang *Transaksi lama* di form atau pakai menu Import Data untuk mengisi tanggal mulai/berakhir sesuai catatan sebelumnya.
- **Perpanjangan** sebelum habis: periode baru disambung mulai tanggal akhir sebelumnya di slot yang sama. Setelah habis: dimulai dari tanggal pembayaran. Setiap perpanjangan adalah transaksi baru + baris `subscription_history`; periode lama tidak diubah.
- Status aktif/berakhir dihitung dari tanggal hari ini (WIB), jadi dashboard dan notifikasi selalu terkini tanpa cron.
- Pembatalan menyimpan alasan, transaksi tetap ada di riwayat dan slot dibebaskan. Transaksi lunas tidak bisa dihapus.
- Laporan & keuangan bisa difilter per akun atau gabungan, dengan rentang tanggal bebas (mis. 22 Nov – 22 Des). Biaya operasional bisa ditandai untuk akun tertentu atau "Umum" (hanya masuk laporan gabungan).
- Dana masuk = transaksi lunas berdasarkan tanggal bayar. HPP dicatat per akun per bulan (unik), tidak terpengaruh perpanjangan. Profit/Loss = Dana Masuk − HPP − Biaya Operasional.
- Semua perubahan (buat, bayar, edit, batal, hapus) tercatat di `audit_logs`.

## Performa

- Kondisi slot dihitung dengan 2 query untuk semua slot. Daftar pelanggan memakai 4 query berapa pun jumlah pelanggannya. Laporan per akun memakai `GROUP BY`. Query yang tidak saling bergantung dijalankan paralel.
- Dalam satu permintaan, layout dan halaman memakai hasil hitungan slot yang sama (`src/lib/page-data.ts`, React `cache`).
- Status tersimpan (`slots.status`, status aktif/berakhir di transaksi) hanya salinan untuk arsip, karena tampilan selalu menghitung dari tanggal WIB. Sinkronisasinya dijalankan setelah halaman terkirim, paling banyak sekali sehari per instance, dan setiap kali data diubah.
- Instance baru hanya mengirim satu permintaan baca untuk memastikan skema sudah terbaru (versi tersimpan di tabel `app_meta`). Migrasi lengkap berjalan otomatis bila versinya berbeda, atau bisa dijalankan sendiri dengan `npm run migrate`. Setiap mengubah logika `migrate()` di `src/db/index.ts`, naikkan `MIGRATION_REV`. Perubahan teks `SCHEMA` terdeteksi otomatis.
- Riwayat menampilkan 100 baris dan Transaksi 50 baris lebih dulu, lalu ada tombol *Tampilkan lebih banyak*. Jumlah, total, dan ekspor tetap mencakup semua data.
- Di Vercel, pilih region fungsi (Settings → Functions → Region) yang sama atau terdekat dengan region database Turso. Setiap query adalah satu perjalanan jaringan, jadi jarak antar-region sangat terasa.

## Backup

- Dari aplikasi: **Pengaturan → Unduh backup (JSON)**.
- Dari komputer: `npm run backup` menyimpan JSON ke `data/backups/` (memakai database di `.env`).
- Turso juga menyimpan riwayat database otomatis (lihat dashboard Turso).

## Pengujian

```bash
npm test          # unit test aturan bisnis + perbandingan hasil & jumlah query dengan versi sebelum optimasi
npm run typecheck
```

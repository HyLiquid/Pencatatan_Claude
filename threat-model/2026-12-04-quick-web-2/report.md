# Threat model cepat (web): Claude Sharing Management System

> **Ini analisis cepat (quick), bukan proses mendalam enam tahap.** Tidak ada tahap *challenge* mendalam dan tidak ada metode terdaftar (STRIDE per elemen, PASTA, LINDDUN) yang dijalankan; pertanyaan gaya STRIDE hanya dipakai sebagai lensa cakupan. Tidak ada build, test, aplikasi yang dijalankan, atau akses jaringan. Semua verifikasi berstatus **not_run**. Tidak ada rubrik risiko, jadi semua risiko **belum diberi peringkat**. File `.env` tidak dibuka, dan tidak ada token atau rahasia yang ditampilkan.

Model mesin: [`quick-report.json`](quick-report.json) (status `partial`). Bukti: [`SYSTEM_UNDER_REVIEW.md`](SYSTEM_UNDER_REVIEW.md).

## Cakupan inspeksi

- **Dibaca penuh (commit 889e343):** 28 file. Semua file fokus Anda: `src/middleware.ts`, `src/lib/session.ts`, `src/lib/auth.ts`, `src/app/actions.ts`, semua route di `src/app/api/`, dan `src/db/index.ts`. Ditambah `queries.ts`, `importer.ts`, `backup.ts`, `period.ts`, `filter.ts`, `utils.ts`, `idle.tsx`, layout, halaman login, README, `.env.example`, `.gitignore` dan `package.json`.
- **Dibaca sebagian:** `subscription.ts` (sekitar setengahnya, termasuk alur buat/bayar/edit/hapus transaksi), `finance.ts` (baris 1–60), `client.tsx` (baris 1–135), halaman detail pelanggan (baris 1–40), serta pencarian pola di semua halaman dan komponen.
- **Tidak dibaca:** isi 9 halaman `(app)` dan komponen `nav`, `slots`, `transactions`, `ui` dan `report-filter` (hanya dicari polanya), `time.ts`, dan `tests/`. **Dikecualikan:** `node_modules`, `.next`, `data/` dan `.env`.
- **Working tree tidak dicek:** ada filter Git LFS, jadi `git status` dilewati.
- **Batas yang belum dipetakan:** cache edge Vercel untuk unduhan privat (G-EDGE) dan koneksi app→Turso (G-DBLINK).

## Cakupan dan asumsi

Aplikasi hanya punya satu peran. Semua pengguna yang login punya kuasa penuh, dan `requireUser()` hanya memeriksa tanda tangan JWT tanpa mencari pengguna di database. Karena tidak ada tenant, otorisasi per objek tidak relevan. Pertanyaan utamanya: bagaimana orang luar bisa mendapat kuasa pemilik, atau mencapai data tanpa kuasa itu.

## Skenario paling penting

| ID | Skenario | Jenis / keyakinan | Syarat kunci |
|---|---|---|---|
| **T-001** | **Pemalsuan sesi lewat secret cadangan.** Jika `AUTH_SECRET` kosong, `session.ts:11-14` menandatangani JWT dengan string tetap yang ada di kode. `/api/health` (tanpa login) memberi tahu apakah `AUTH_SECRET` terisi, jadi penyerang bisa memastikan dulu, lalu membuat token untuk username apa pun dan mendapat akses penuh, termasuk `/api/backup`. | kelemahan terbukti di kode / sedang | `AUTH_SECRET` tidak diisi di produksi (G-DEPLOYENV) |
| **T-004** | **Kebocoran konfigurasi tanpa login.** `/api/health` mengembalikan status rahasia (terisi atau tidak), host database dan pesan error database mentah. | kelemahan terbukti / tinggi | Deploy publik |
| **T-002** | **Tebak password.** `loginAction` tidak membatasi percobaan, tidak memberi jeda dan tidak mengunci akun; panjang password minimal hanya 6. | hipotesis desain / sedang | Tidak ada rate limit di platform (G-RATELIMIT) |
| **T-003** | **Password default.** Jika `ADMIN_PASSWORD` kosong saat database pertama dibuat, akun pemilik memakai password default yang tertulis di README (`db/index.ts:321-334`). | kelemahan terbukti / rendah | Env kosong dan password belum diganti |
| **T-005** | **Sesi tidak bisa dicabut.** Logout hanya menghapus cookie, dan ganti password tidak membatalkan token lain. Karena sesi memperpanjang diri sendiri, token curian yang dipakai sekali per jendela idle berlaku tanpa batas. | hipotesis desain / sedang | Token sudah dicuri |
| **T-006** | **Perlindungan satu lapis.** `/api/backup` (dump semua pelanggan, keuangan dan log audit) dan `/api/export` tidak memeriksa login di dalam handler. Halaman `(app)` juga tidak memeriksa sendiri; semuanya bergantung pada middleware (dan layout untuk halaman). | hipotesis desain / rendah | Middleware tidak berjalan atau matcher berubah |
| **T-007** | **Perubahan state lintas situs.** GET `/api/backup` menulis log audit, dan cookie `Lax` ikut terkirim pada navigasi lintas situs. Perlindungan Origin bawaan Next.js untuk server action tidak diperiksa. | hipotesis desain / rendah | G-FRAMEWORK |
| **T-008** | **Injeksi formula di ekspor CSV.** Nama, catatan dan data hasil import ditulis ke CSV tanpa menetralkan awalan `= + - @`, sehingga bisa dieksekusi sebagai formula saat dibuka di Excel. | hipotesis desain / rendah | Teks dipengaruhi pihak luar (mis. CSV import) |

Usulan skala peringkat ada di keputusan `DEC-RUBRIC` dan menunggu persetujuan Anda.

## Perlindungan yang terlihat

- JWT HS256 dengan masa berlaku sama dengan jendela idle. Cookie `httpOnly`, `SameSite=Lax`, dan `Secure` di produksi.
- Middleware menjaga semua rute kecuali health dan manifest. Setiap server action yang mengubah data memanggil `requireUser()` lewat `run()`.
- Password di-hash dengan bcrypt.
- Semua query yang terbaca memakai parameter terikat (`queries.ts`, `actions.ts`, `importer.ts`, `subscription.ts`, `finance.ts`). Transaksi ditulis di dalam transaksi database.
- Backup tidak menyertakan tabel `users`.
- Tidak ditemukan `dangerouslySetInnerHTML`, `innerHTML` atau `eval`. Hasil action ditampilkan sebagai teks oleh React.
- Tidak ada skrip pihak ketiga.
- Import CSV dibatasi 2 MB dan divalidasi per baris.

## Usulan perbaikan (semua berstatus `proposed`)

1. **TR-001 (paling penting):** di produksi, tolak berjalan atau tolak sesi jika `AUTH_SECRET` kosong atau terlalu pendek. Ini menutup T-001.
2. **TR-002:** batasi `/api/health` menjadi sinyal hidup/mati saja.
3. **TR-003:** batasi login yang gagal, jangan membuat password default di produksi (paksa ganti saat login pertama), dan pertimbangkan password lebih panjang atau 2FA.
4. **TR-004:** buat sesi bisa dicabut, misalnya dengan versi token per pengguna atau tabel sesi, plus batas umur sesi absolut.
5. **TR-005:** periksa sesi di dalam setiap handler API yang mengembalikan data privat.
6. **TR-006:** jadikan GET bebas efek samping, dan pastikan pemeriksaan Origin di framework mencakup server action.
7. **TR-007:** netralkan awalan formula di sel CSV dan tulis sel XLSX sebagai string.
8. **TR-008:** tandai respons backup dan ekspor agar tidak disimpan oleh cache bersama.

Tidak ada *secure-coding pack*, jadi pengaturan spesifik framework tidak diresepkan (G-PACK).

## Verifikasi berikutnya (dirancang, `not_run`)

V-001 sampai V-008 di JSON masing-masing punya prasyarat serta kriteria lulus, gagal dan tidak meyakinkan. Yang paling cepat memberi jawaban:

- **Cek nama variabel di Vercel:** pastikan `AUTH_SECRET` (min. 32 karakter acak) dan `ADMIN_PASSWORD` terisi, dan password default sudah diganti. Ini menutup G-DEPLOYENV untuk T-001 dan T-003.
- **V-001:** di staging tanpa `AUTH_SECRET`, coba akses `/dashboard` dengan token yang ditandatangani string cadangan.
- **V-004:** pakai ulang cookie salinan setelah logout atau ganti password di sesi lain.

## Batasan analisis dan gap terbuka

- **G-DEPLOYENV:** nilai env produksi belum diketahui.
- **G-RATELIMIT:** throttling di platform belum diketahui.
- **G-FRAMEWORK:** pemeriksaan Origin dan header cache bawaan Next.js belum diperiksa.
- **G-EDGE / G-DBLINK:** cache edge dan koneksi ke Turso belum dipetakan.
- **G-UIREAD:** sebagian besar isi halaman dan komponen hanya dicari polanya.
- **G-PACK:** tidak ada secure-coding pack.
- **G-WORKTREE:** working tree tidak dicek.

Belum dinilai: DoS dan kuota, kebenaran aturan bisnis, kerentanan dependensi, serta kewajiban privasi atas nama dan nomor HP pelanggan. Jumlah record menggambarkan apa yang dimodelkan, bukan jaminan keamanan.

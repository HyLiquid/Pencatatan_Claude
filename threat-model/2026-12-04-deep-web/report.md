# Threat model mendalam (web): Claude Sharing Management System

> Run ini menjalankan keenam tahap deep (00–05) secara berurutan. Setiap tahap membaca file JSON tahap sebelumnya. Analisis hanya membaca kode sumber: tidak ada build, test, aplikasi yang dijalankan, konfigurasi Vercel/Turso yang diperiksa, atau akses jaringan. Tidak ada metode terdaftar (STRIDE per elemen, PASTA, LINDDUN) yang dijalankan; pertanyaan gaya STRIDE dan delapan cek web hanya dipakai sebagai lensa cakupan. Semua verifikasi berstatus **not_run**, dan semua risiko **belum diberi peringkat** karena tidak ada rubrik. `.env` tidak dibuka, dan tidak ada token atau rahasia yang ditampilkan.

Model lengkap: [`05-report.json`](05-report.json) (`TM_REPORT`, revisi r05, status `partial`). Tahap: [00](00-context.md) · [01](01-system-model.md) · [02](02-analysis.md) · [03](03-reviewed-model.md) · [04](04-treatment-plan.md). Bukti: [`SYSTEM_UNDER_REVIEW.md`](SYSTEM_UNDER_REVIEW.md).

## Cakupan inspeksi

- **Dibaca penuh di tahap 00 (commit 889e343):** 31 file. Ini mencakup semua file fokus Anda (`src/middleware.ts`, `src/lib/session.ts`, `src/app/actions.ts`, semua route di `src/app/api/`, `src/db/index.ts`), seluruh `src/lib/` (termasuk `subscription.ts`, `finance.ts`, `importer.ts`, `time.ts`), layout, halaman login, `idle.tsx`, README, `.env.example`, `.gitignore`, `package.json`, `next.config.mjs` dan `scripts/backup.ts`.
- **Sebagian:** `client.tsx` (baris 1–135), halaman detail pelanggan (baris 1–40), `package-lock.json` (entri Next.js saja), serta pencarian pola di semua halaman dan komponen.
- **Tidak dibaca:** isi 9 halaman `(app)` dan komponen `transactions`, `slots`, `ui`, `nav`, `report-filter` (hanya dicari polanya), `tests/`. **Dikecualikan:** `node_modules`, `.next`, `data/`, `.env`.
- **Working tree tidak dicek** karena ada filter Git LFS.
- **Batas yang belum dipetakan:** cache edge Vercel untuk respons privat (G-EDGE) dan koneksi app→Turso (G-DBLINK).

## Gambaran sistem (tahap 01)

Hanya ada satu peran, yaitu pemilik, dengan kuasa penuh atas semua record. Tidak ada tenant dan tidak ada kepemilikan per objek, jadi cek pengikatan objek tidak relevan (COV-W2). Batas kepercayaan yang dimodelkan:

| Batas | Perlindungan yang terlihat |
|---|---|
| B-NET-EDGE: internet → middleware edge | Gerbang sesi di semua path kecuali `/api/health` dan manifest |
| B-EDGE-APP: edge → fungsi | Pemeriksaan kedua (`requireUser`) hanya di server action dan layout `(app)`; **tidak ada** di handler API maupun di halaman |
| B-XSITE: situs lain → origin aplikasi | Cookie `SameSite=Lax`, `httpOnly`, `Secure` di produksi |
| B-APP-DB: fungsi → Turso | Token Turso; transport dan cakupan izin token belum diamati |
| B-EXPORT: file ekspor → spreadsheet | Tidak ada netralisasi formula |

## Ancaman setelah ditantang (tahap 02 → 03)

| ID | Skenario | Jenis | Keyakinan akhir |
|---|---|---|---|
| **T-001** | Jika `AUTH_SECRET` kosong, JWT ditandatangani dengan string cadangan yang ada di kode. `/api/health` memberi tahu orang luar apakah secret terisi. Penyerang lalu membuat token sendiri dan mendapat akses penuh, termasuk `/api/backup`. | kelemahan terbukti di kode | sedang |
| **T-004** | `/api/health` tanpa login membocorkan status konfigurasi, host database dan pesan error mentah. | kelemahan terbukti | tinggi |
| **T-002** | Tebak password lewat `loginAction`: tanpa batas percobaan, panjang minimal 6, dan waktu respons bisa membedakan username yang ada. | hipotesis desain | sedang |
| **T-003** | Password default yang terdokumentasi dipakai jika `ADMIN_PASSWORD` kosong saat database pertama dibuat. Ini berlaku juga di Vercel. | kelemahan terbukti | rendah |
| **T-005** | Sesi tidak bisa dicabut: logout dan ganti password tidak membatalkan token lain, dan perpanjangan otomatis membuat token curian berlaku tanpa batas. | hipotesis desain | sedang → **rendah** |
| **T-006** | Data privat dijaga satu lapis: `/api/backup` dan `/api/export` tidak memeriksa sesi di dalam handler, dan halaman bergantung pada layout plus middleware. | hipotesis desain | rendah |
| **T-007** | Perubahan state lintas situs: GET `/api/backup` menulis log audit; perlindungan server action bergantung pada `Lax` dan pemeriksaan Origin bawaan framework yang belum diverifikasi. | hipotesis desain | rendah |
| **T-008** | Injeksi formula: nama, catatan dan data import masuk ke CSV atau laporan tanpa netralisasi `= + - @`. | hipotesis desain | rendah |
| **T-009** | **(baru di run deep)** Switch debug dihormati di semua environment: `INSECURE_COOKIE=1` menghapus flag `Secure`, dan `FAKE_TODAY` (`time.ts:22`) membekukan tanggal bisnis sehingga masa berlaku dan pelepasan slot salah. | kelemahan terbukti di kode | rendah |

**Hasil tantangan (tahap 03):**

- **T-005 diturunkan ke rendah.** Pencurian token butuh akses ke perangkat atau jaringan. `httpOnly`, tidak adanya sink HTML mentah, dan flag `Secure` menutup jalur pencurian yang umum. Celah pencabutan sesinya sendiri tetap terkonfirmasi di kode.
- **T-007 tetap rendah.** Cookie `Lax` tidak ikut pada POST lintas situs maupun di iframe lintas situs, jadi clickjacking dan CSRF lewat form tidak membawa sesi.
- **T-001 tetap sedang.** Satu-satunya hal yang menggagalkannya adalah `AUTH_SECRET` benar-benar terisi, dan itu belum terbukti.

Tidak ada ancaman yang digabung atau dipensiunkan, dan tidak ada konflik antar sumber.

## Perlindungan yang terlihat

Semua kontrol berikut berstatus implemented (terlihat di kode, belum diuji):

- **C-JWT:** JWT HS256 dengan masa berlaku sama dengan jendela idle.
- **C-COOKIE:** cookie `httpOnly`, `Lax`, dan `Secure` di produksi.
- **C-MIDDLEWARE:** gerbang sesi di edge untuk semua path selain health dan manifest.
- **C-REQUIREUSER:** pemeriksaan sesi di setiap server action dan di layout `(app)`.
- **C-BCRYPT:** password di-hash dengan bcrypt.
- **C-PARAMSQL:** semua nilai dari pengguna dikirim sebagai parameter SQL terikat, dibaca di seluruh `lib/`, `db/` dan action.
- **C-INERT-HTML:** teks pelanggan dirender sebagai teks React biasa.
- **C-BACKUPSCOPE:** backup tidak menyertakan hash password.
- **C-IDLE:** logout otomatis saat idle.
- **C-IMPORTLIMIT:** import CSV dibatasi 2 MB dan divalidasi per baris.
- **C-NOTHIRDPARTY:** tidak ada skrip atau resource pihak ketiga.

Selain itu, semua perubahan transaksi dan akun berjalan di dalam transaksi database.

## Register aksi

Pemilik dan tanggal: **tidak diketahui**, karena tidak ada yang diberikan.

| ID | Untuk | Status | Langkah berikutnya |
|---|---|---|---|
| TR-001 | T-001 | proposed | Di produksi, tolak berjalan tanpa `AUTH_SECRET` yang kuat. **Prioritas tertinggi.** |
| TR-002 | T-004, T-001 | proposed | Kurangi `/api/health` menjadi sinyal hidup/mati saja |
| TR-003 | T-002, T-003 | proposed | Batasi login gagal, samakan waktu respons, jangan buat password default di produksi |
| TR-004 | T-005 | proposed | Buat sesi bisa dicabut (versi token per pengguna atau tabel sesi) dan tambahkan umur maksimum absolut |
| TR-005 | T-006 | proposed | Periksa sesi di setiap handler API dan halaman yang mengembalikan data privat |
| TR-006 | T-007 | proposed | Jadikan GET bebas efek samping; pastikan pemeriksaan Origin framework mencakup server action |
| TR-007 | T-008 | proposed | Netralkan awalan formula di CSV; simpan sel XLSX sebagai string |
| TR-008 | T-006 | proposed | Tandai respons privat agar tidak disimpan cache bersama |
| TR-009 | T-009 | proposed | Abaikan atau tolak `INSECURE_COOKIE` dan `FAKE_TODAY` di produksi |
| V-001 – V-009 | sesuai pasangan TR | not_run | Uji di staging dengan izin Anda; setiap hasil hanya berlaku untuk rute dan environment yang diuji |
| G-DEPLOYENV | T-001, T-003, T-009 | open | Daftar **nama** variabel env produksi di Vercel (tanpa nilai) |
| G-RATELIMIT | T-002 | open | Konfigurasi firewall/WAF Vercel |
| G-FRAMEWORK | T-006, T-007 | open | Dokumentasi Next.js 15.5.29 atau observasi header dan penolakan Origin |
| G-EDGE / G-Q-CACHE | T-006 | open | Header respons `/api/backup` dan halaman lewat edge produksi |
| G-DBLINK | B-APP-DB | open | Skema URL dan cakupan izin token Turso (tanpa nilai) |
| G-Q-AUTHORITY / G-Q-SIGNOUT | T-007 / T-005 | open | Hasil V-006 / V-004 |
| G-UIREAD | halaman | open | Baca penuh isi halaman dan komponen |
| G-CHAL-RUNTIME | semua | open | Uji staging sesuai V-001 – V-009 |
| G-CHAL-SUPPLY | dependensi/deploy | open | Audit dependensi dan akses repo/deploy |
| G-PACK | semua TR | open | Secure-coding pack Next.js yang terverifikasi |
| G-WORKTREE | — | open | `git status` dengan izin Anda |
| G-SHEETEP, G-LIBTARGET | topologi | open | Tidak perlu tindakan; endpoint di luar sistem atau library dalam proses |

Usulan skala peringkat ada di **DEC-RUBRIC** (proposed) dan menunggu persetujuan Anda. Tidak ada keputusan dari Anda yang tercatat.

## Yang tidak dikerjakan

- Tidak ada metode terdaftar dan tidak ada analisis privasi atau regulasi.
- Tidak ada uji runtime, sehingga semua tantangan di tahap 03 hanya berdasarkan kode (G-CHAL-RUNTIME).
- Rantai pasok dan dependensi tidak diaudit.
- Lensa DoS hanya parsial: setiap render halaman menjalankan penulisan `syncStatuses`, dan kuota platform tidak diketahui.
- Repudiasi hanya parsial: log audit tidak mencatat pelaku, dan login/logout tidak diaudit.

Jumlah record menggambarkan apa yang dimodelkan, bukan jaminan keamanan atau kesiapan produksi.

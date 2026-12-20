# Desain Claude Sharing

Aplikasi kerja (mode *Operate*): pemilik usaha mencatat transaksi, memantau slot, dan membaca kas.
Arah visual: **buku kas** — teliti, tenang, rapi. Angka dan status yang memimpin, bukan dekorasi.

## Token (src/app/globals.css)

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `background` | #111110 | latar halaman |
| `card` | #181817 | kartu, tabel |
| `popover` | #1e1e1d | dialog, menu |
| `muted` | #242422 | hover, menu aktif, trek batang |
| `border` / `input` | #2c2c2a / #363633 | garis rambut / garis input |
| `foreground` | #edece9 | teks utama |
| `muted-foreground` | #a09f9a | teks kedua (7:1) |
| `faint` | #8c8b85 | meta, label tabel (≥ 4.5:1 di atas card) |
| `primary` | #f08038 | satu aksen: logo, menu aktif, fokus |
| `ok` / `warn` / `bad` / `info` | hijau / kuning / merah / biru | hanya untuk status |

Aturan: tidak ada gradien, kaca, atau glow. Warna status tidak dipakai sebagai hiasan.
Tombol utama berwarna terang (`foreground`), bukan oranye; oranye cukup satu titik perhatian per layar.

## Tipografi & angka

- Judul halaman `text-2xl font-semibold`, judul bagian `.section-title` (base, medium).
- Huruf besar hanya di awal kalimat ("Manajemen slot", bukan "Manajemen Slot").
- Semua angka uang dan jumlah memakai `tabular-nums`, rata kanan di tabel.
- Tanggal di tabel sempit: `formatTanggalPendek` ("18 Jan 2027") dan `formatRentang` ("18 Jan – 18 Feb 2027").

## Komponen kunci (src/components/ui.tsx, slots.tsx)

- **CashSummary** — kartu gaya struk: profit besar, lalu dana masuk − HPP − biaya, dan batang pembagian dana.
- **StatStrip** — empat angka dalam satu kartu, dipisah garis rambut.
- **Papan slot** — satu tile per slot; slot kosong bergaris putus. **Garis masa berlaku** (ciri khas):
  abu-abu, kuning saat sisa ≤ 3 hari.
- **Badge status** — titik berwarna + teks tenang.

## Ikon (src/components/icons.tsx)

Ikon menu digambar khusus; ikon umum (tutup, plus, lonceng, menu, keluar, peringatan) tetap lucide-react.

| Keputusan | Alasan |
|---|---|
| grid 24, area hidup 2–22 | sama dengan lucide yang sudah dipakai |
| garis 1.5, ujung & sambungan bulat | `svg.lucide { stroke-width: 1.5px }` di globals.css |
| sudut 2 | `--radius` 0.5rem diperkecil ke skala ikon |
| satu warna `currentColor` | menu aktif cukup mengganti warna teks ke `primary` |
| satu metafora per konsep | ringkasan = penunjuk, transaksi = struk, slot = papan 2×2 dengan satu kotak kosong |

Menambah ikon: buat `icon("nama", <>…</>)` baru di icons.tsx dengan aturan di atas, cek di 16 px
(ukuran menu samping) dan 20 px (navigasi bawah HP).

## Aksesibilitas

- Fokus keyboard selalu terlihat (outline oranye 2px); tombol dan input memakai cincin sendiri.
- Kontras teks minimal 4.5:1; target sentuh 40px di HP (`h-10`), 36px di desktop.
- `prefers-reduced-motion` mematikan transisi dan animasi.

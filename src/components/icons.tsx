/**
 * Ikon khusus Claude Sharing (menu utama).
 *
 * Gaya (diturunkan dari proyek, lihat docs/DESIGN.md → Ikon):
 * - grid 24, area hidup 2–22, garis 1.5 (sama dengan `svg.lucide` di globals.css), ujung & sambungan bulat
 * - sudut 2 (≈ --radius 0.5rem diperkecil ke skala ikon), satu warna: currentColor
 * - ikon umum (tutup, plus, lonceng, menu, keluar, peringatan) tetap dari lucide-react
 *
 * Semua path digambar khusus untuk proyek ini. Tambah ikon baru dengan pola yang sama:
 * satu fungsi `icon(name, children)` di bawah, tanpa fill, tanpa warna tetap.
 */
import type { SVGProps } from "react";

export type AppIconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number; title?: string };
export type AppIcon = (props: AppIconProps) => React.ReactElement;

function icon(name: string, children: React.ReactNode): AppIcon {
  function Icon({ size = 24, title, className, ...rest }: AppIconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`app-icon app-icon-${name}${className ? ` ${className}` : ""}`}
        role={title ? "img" : undefined}
        aria-hidden={title ? undefined : true}
        {...rest}
      >
        {title && <title>{title}</title>}
        {children}
      </svg>
    );
  }
  Icon.displayName = `Icon(${name})`;
  return Icon;
}

/** Ringkasan: penunjuk setengah lingkaran, keadaan usaha sekilas. */
export const IconRingkasan = icon(
  "ringkasan",
  <>
    <path d="M3 15.5a9 9 0 0 1 18 0" />
    <path d="M12 15.5l4.5-5M3 19.5h18" />
  </>,
);

/** Transaksi baru: struk bergerigi dengan tanda tambah. */
export const IconStruk = icon(
  "struk",
  <>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
    <path d="M12 8v6M9 11h6" />
  </>,
);

/** Pelanggan: satu orang, kepala dan bahu. */
export const IconPelanggan = icon(
  "pelanggan",
  <>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20a7 7 0 0 1 14 0" />
  </>,
);

/** Slot: papan 2×2, satu kotak kosong bergaris putus (sama seperti tile "Kosong"). */
export const IconSlot = icon(
  "slot",
  <>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2" strokeDasharray="2.2 2" />
  </>,
);

/** Riwayat: buku besar dengan punggung dan dua baris catatan. */
export const IconRiwayat = icon(
  "riwayat",
  <>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M9 3v18M12.5 9h3M12.5 13h3" />
  </>,
);

/** Keuangan: kotak kas dengan tutup dan kunci bulat. */
export const IconKas = icon(
  "kas",
  <>
    <rect x="3" y="6" width="18" height="14" rx="2" />
    <path d="M3 10.5h18M7 6V4.5h10V6" />
    <circle cx="12" cy="15" r="1.75" />
  </>,
);

/** Import: baki dengan panah masuk. */
export const IconImport = icon(
  "import",
  <>
    <path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    <path d="M12 3v11M8 10l4 4 4-4" />
  </>,
);

/** Laporan: lembar dengan tiga batang. */
export const IconLaporan = icon(
  "laporan",
  <>
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <path d="M8.5 17v-3.5M12 17V9M15.5 17v-5.5" />
  </>,
);

/** Pengaturan: dua penggeser. */
export const IconPengaturan = icon(
  "pengaturan",
  <>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </>,
);

export const APP_ICONS = {
  ringkasan: IconRingkasan,
  struk: IconStruk,
  pelanggan: IconPelanggan,
  slot: IconSlot,
  riwayat: IconRiwayat,
  kas: IconKas,
  import: IconImport,
  laporan: IconLaporan,
  pengaturan: IconPengaturan,
} as const;

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu as MenuIcon } from "lucide-react";
import { IconImport, IconKas, IconLaporan, IconPelanggan, IconPengaturan, IconRingkasan, IconRiwayat, IconSlot, IconStruk, type AppIcon } from "@/components/icons";

export const ITEMS: { href: string; label: string; icon: AppIcon }[] = [
  { href: "/dashboard", label: "Dashboard", icon: IconRingkasan },
  { href: "/transaksi", label: "Transaksi", icon: IconStruk },
  { href: "/pelanggan", label: "Pelanggan", icon: IconPelanggan },
  { href: "/slot", label: "Manajemen slot", icon: IconSlot },
  { href: "/riwayat", label: "Riwayat pembelian", icon: IconRiwayat },
  { href: "/keuangan", label: "Keuangan", icon: IconKas },
  { href: "/import", label: "Import data", icon: IconImport },
  { href: "/laporan", label: "Laporan", icon: IconLaporan },
  { href: "/pengaturan", label: "Pengaturan", icon: IconPengaturan },
];

export function NavLinks({ alerts }: { alerts: number }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 px-3 py-2">
      {ITEMS.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 ${
              active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <i.icon size={16} aria-hidden className={active ? "text-primary" : ""} />
            <span className="flex-1">{i.label}</span>
            {i.href === "/pelanggan" && alerts > 0 && (
              <span className="text-xs tabular-nums text-warn" title={`${alerts} berakhir hari ini`}>{alerts}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}


const TABS = ["/dashboard", "/transaksi", "/pelanggan", "/slot"];
const SHORT: Record<string, string> = { "/dashboard": "Beranda", "/transaksi": "Transaksi", "/pelanggan": "Pelanggan", "/slot": "Slot" };

/** Navigasi bawah ala aplikasi untuk HP (Android/iOS) + menu lengkap dalam sheet. */
export function BottomNav({ alerts, menu }: { alerts: number; menu: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);
  const tabs = ITEMS.filter((i) => TABS.includes(i.href));
  const inMenu = !TABS.some((t) => path === t || path.startsWith(t + "/"));
  return (
    <>
      <nav
        className="glass-panel fixed inset-x-0 bottom-0 z-40 border-t pb-safe-b lg:hidden"
        aria-label="Navigasi utama"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((i) => {
            const active = path === i.href || path.startsWith(i.href + "/");
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${active ? "font-medium text-foreground" : "text-muted-foreground"}`}
              >
                <i.icon size={20} aria-hidden className={active ? "text-primary" : ""} />
                {SHORT[i.href]}
                {i.href === "/pelanggan" && alerts > 0 && (
                  <span className="absolute right-[24%] top-2.5 h-2 w-2 rounded-full bg-warn" aria-label={`${alerts} berakhir hari ini`} />
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${inMenu ? "font-medium text-foreground" : "text-muted-foreground"}`}
          >
            <MenuIcon size={20} aria-hidden className={inMenu ? "text-primary" : ""} />
            Menu
          </button>
        </div>
      </nav>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="glass-solid absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-x-0 border-b-0 pb-safe-b shadow-2xl">
            <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted" />
            {menu}
          </div>
        </div>
      )}
    </>
  );
}

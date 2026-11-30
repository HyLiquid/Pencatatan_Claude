"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export const ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10" },
  { href: "/transaksi", label: "Transaksi", icon: "M12 4v16m8-8H4" },
  { href: "/pelanggan", label: "Pelanggan", icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" },
  { href: "/slot", label: "Manajemen Slot", icon: "M4 5h16v4H4zM4 10h16v4H4zM4 15h16v4H4z" },
  { href: "/riwayat", label: "Riwayat Pembelian", icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
  { href: "/keuangan", label: "Keuangan", icon: "M12 8c-2 0-3 .9-3 2s1 2 3 2 3 .9 3 2-1 2-3 2m0-8V6m0 10v2M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
  { href: "/import", label: "Import Data", icon: "M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0 0l-4-4m4 4l4-4" },
  { href: "/laporan", label: "Laporan", icon: "M9 17v-6m4 6V7m4 10v-3M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z" },
  { href: "/pengaturan", label: "Pengaturan", icon: "M10.3 4.3a1.7 1.7 0 013.4 0 1.7 1.7 0 002.6 1.1 1.7 1.7 0 012.4 2.4 1.7 1.7 0 001 2.5 1.7 1.7 0 010 3.4 1.7 1.7 0 00-1 2.6 1.7 1.7 0 01-2.4 2.4 1.7 1.7 0 00-2.6 1 1.7 1.7 0 01-3.4 0 1.7 1.7 0 00-2.5-1 1.7 1.7 0 01-2.4-2.4 1.7 1.7 0 00-1.1-2.6 1.7 1.7 0 010-3.4 1.7 1.7 0 001.1-2.5 1.7 1.7 0 012.4-2.4 1.7 1.7 0 002.5-1.1zM15 12a3 3 0 11-6 0 3 3 0 016 0z" },
];

export function NavLinks({ alerts }: { alerts: number }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 p-3">
      {ITEMS.map((i) => {
        const active = path === i.href || path.startsWith(i.href + "/");
        return (
          <Link
            key={i.href}
            href={i.href}
            className={`flex h-10 items-center gap-3 rounded-md px-3 text-sm ${
              active ? "bg-sidebar-accent font-medium text-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            }`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={i.icon} />
            </svg>
            <span className="flex-1">{i.label}</span>
            {i.href === "/pelanggan" && alerts > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white">{alerts}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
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
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-safe-b backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
        aria-label="Navigasi utama"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((i) => {
            const active = path === i.href || path.startsWith(i.href + "/");
            return (
              <Link
                key={i.href}
                href={i.href}
                className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                <Icon d={i.icon} />
                {SHORT[i.href]}
                {i.href === "/pelanggan" && alerts > 0 && (
                  <span className="absolute right-[22%] top-2 grid h-4 min-w-4 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                    {alerts}
                  </span>
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${inMenu ? "font-semibold text-foreground" : "text-muted-foreground"}`}
          >
            <Icon d="M4 6h16M4 12h16M4 18h16" />
            Menu
          </button>
        </div>
      </nav>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t bg-background pb-safe-b shadow-xl">
            <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted" />
            {menu}
          </div>
        </div>
      )}
    </>
  );
}

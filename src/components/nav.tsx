"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, Plus, Users, Layers, History, Wallet, Upload, BarChart3, Settings, Menu as MenuIcon, type LucideIcon } from "lucide-react";

export const ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transaksi", label: "Transaksi", icon: Plus },
  { href: "/pelanggan", label: "Pelanggan", icon: Users },
  { href: "/slot", label: "Manajemen Slot", icon: Layers },
  { href: "/riwayat", label: "Riwayat Pembelian", icon: History },
  { href: "/keuangan", label: "Keuangan", icon: Wallet },
  { href: "/import", label: "Import Data", icon: Upload },
  { href: "/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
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
            className={`flex h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${
              active ? "bg-orange-500/15 font-medium text-orange-400" : "text-white/60 hover:bg-white/10 hover:text-white"
            }`}
          >
            <i.icon size={18} aria-hidden />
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
                className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${active ? "font-semibold text-orange-400" : "text-white/60"}`}
              >
                <i.icon size={22} aria-hidden />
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
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${inMenu ? "font-semibold text-orange-400" : "text-white/60"}`}
          >
            <MenuIcon size={22} aria-hidden />
            Menu
          </button>
        </div>
      </nav>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="glass-solid absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-x-0 border-b-0 pb-safe-b shadow-2xl">
            <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted" />
            {menu}
          </div>
        </div>
      )}
    </>
  );
}

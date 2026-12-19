import Link from "next/link";
import { after } from "next/server";
import { Bell, LogOut } from "lucide-react";
import { Logo, LogoMark } from "@/components/logo";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { syncStatusesOncePerDay } from "@/lib/subscription";
import { formatTanggal } from "@/lib/time";
import { requestToday, slotsOverviewForRequest } from "@/lib/page-data";
import { logoutAction } from "@/app/actions";
import { NavLinks } from "@/components/nav";
import { Toaster } from "@/components/client";
import { BottomNav } from "@/components/nav";
import { IdleLogout } from "@/components/idle";
import { idleMinutes } from "@/lib/session";

export const dynamic = "force-dynamic";

function Brand({ uid }: { uid: string }) {
  return (
    <Link href="/dashboard" className="flex items-center px-5 py-4">
      <Logo uid={uid} sub="Management System" />
    </Link>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const today = requestToday();
  // Status tersimpan hanya salinan arsip (tampilan selalu dihitung dari tanggal), jadi disinkronkan
  // setelah respons terkirim dan paling banyak sekali sehari per instance: tidak memperlambat halaman.
  after(async () => {
    try {
      await syncStatusesOncePerDay(await getDb(), today);
    } catch (e) {
      console.error("[syncStatuses]", e);
    }
  });
  // Dipakai bersama dengan halaman (dashboard, slot, dll.) tanpa query ulang.
  const alerts = (await slotsOverviewForRequest(today)).filter((s) => s.status === "akan_berakhir");

  const sidebar = (uid: string) => (
    <div className="flex h-full flex-col">
      <Brand uid={uid} />
      <NavLinks alerts={alerts.length} />
      <div className="mt-auto border-t border-white/10 p-3">
        <form action={logoutAction}>
          <button className="btn-ghost w-full justify-start text-muted-foreground"><LogOut size={16} aria-hidden /> Keluar ({user})</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="glass-panel fixed inset-y-0 left-0 hidden w-64 border-r lg:block">{sidebar("side")}</aside>
      <header className="glass-panel sticky top-0 z-30 border-b pt-safe-t">
        <div className="flex h-14 items-center gap-2 px-4 sm:px-6">
        <Link href="/dashboard" className="lg:hidden" aria-label="Beranda"><LogoMark uid="header" size={32} /></Link>
        <p className="text-sm text-muted-foreground">
          <span className="hidden sm:inline">Hari ini: </span>
          <span className="font-medium text-foreground">{formatTanggal(today)}</span>
          <span className="text-xs text-muted-foreground/80"> (WIB)</span>
        </p>
        <details className="relative ml-auto">
          <summary className="btn-ghost relative h-10 w-10 cursor-pointer list-none px-0 [&::-webkit-details-marker]:hidden" aria-label="Notifikasi">
            <Bell size={20} aria-hidden />
            {alerts.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white">
                {alerts.length}
              </span>
            )}
          </summary>
          <div className="glass-solid absolute right-0 z-40 mt-2 rounded-2xl w-[min(18rem,calc(100vw-2rem))] p-3 text-sm shadow-lg">
            <p className="mb-2 font-semibold">Pengingat hari ini</p>
            {alerts.length === 0 ? (
              <p className="text-muted-foreground">Tidak ada langganan yang berakhir hari ini.</p>
            ) : (
              <ul className="space-y-2">
                {alerts.map((a) => (
                  <li key={a.slot_id} className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-3 py-2">
                    <Link href={`/pelanggan/${a.customer_id}`} className="font-medium hover:underline">
                      {a.customer_name}
                    </Link>
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      {a.slot_name} · berakhir {formatTanggal(a.final_end)} · perlu diperpanjang
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:pb-10 lg:pt-6">{children}</main>
      <BottomNav alerts={alerts.length} menu={sidebar("menu")} />
      <IdleLogout minutes={idleMinutes()} />
      <Toaster />
    </div>
  );
}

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
    <Link href="/dashboard" className="flex h-14 items-center px-5">
      <Logo uid={uid} />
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
      <div className="mt-auto border-t border-border px-3 py-3">
        <form action={logoutAction}>
          <button className="btn-ghost h-9 w-full justify-start gap-3 px-3 font-normal md:h-9">
            <LogOut size={16} aria-hidden /> Keluar
            <span className="ml-auto text-xs text-faint">{user}</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="glass-panel fixed inset-y-0 left-0 hidden w-64 border-r lg:block">{sidebar("side")}</aside>
      <header className="glass-panel sticky top-0 z-30 border-b pt-safe-t">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
        <Link href="/dashboard" className="lg:hidden" aria-label="Beranda"><LogoMark size={28} /></Link>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground">{formatTanggal(today)}</span>
          <span className="text-faint"> · WIB</span>
        </p>
        <details className="relative ml-auto">
          <summary className="btn-ghost relative h-10 w-10 cursor-pointer list-none px-0 md:h-9 md:w-9 [&::-webkit-details-marker]:hidden" aria-label={`Pengingat, ${alerts.length} berakhir hari ini`}>
            <Bell size={18} aria-hidden />
            {alerts.length > 0 && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-warn ring-2 ring-background" />
            )}
          </summary>
          <div className="glass-solid absolute right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl text-sm shadow-xl shadow-black/40">
            <p className="border-b border-border px-4 py-3 font-medium">
              Berakhir hari ini <span className="font-normal tabular-nums text-faint">{alerts.length}</span>
            </p>
            {alerts.length === 0 ? (
              <p className="px-4 py-4 text-faint">Tidak ada langganan yang berakhir hari ini</p>
            ) : (
              <ul className="divide-y divide-border">
                {alerts.map((a) => (
                  <li key={a.slot_id}>
                    <Link href={`/pelanggan/${a.customer_id}`} className="block px-4 py-3 transition-colors hover:bg-muted/60">
                      <span className="font-medium text-foreground">{a.customer_name}</span>
                      <span className="mt-0.5 block text-xs text-faint">{a.label} · perlu diperpanjang</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">{children}</main>
      <BottomNav alerts={alerts.length} menu={sidebar("menu")} />
      <IdleLogout minutes={idleMinutes()} />
      <Toaster />
    </div>
  );
}

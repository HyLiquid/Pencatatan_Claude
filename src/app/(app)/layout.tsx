import Link from "next/link";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { expiringToday, syncStatuses } from "@/lib/subscription";
import { formatTanggal, todayJakarta } from "@/lib/time";
import { logoutAction } from "@/app/actions";
import { NavLinks } from "@/components/nav";
import { Toaster } from "@/components/client";
import { BottomNav } from "@/components/nav";
import { IdleLogout } from "@/components/idle";
import { idleMinutes } from "@/lib/session";

export const dynamic = "force-dynamic";

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-5 py-4">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-sm font-bold text-brand-foreground">CS</span>
      <span className="leading-tight">
        <span className="block text-sm font-bold text-foreground">Claude Sharing</span>
        <span className="block text-[11px] text-muted-foreground">Management System</span>
      </span>
    </Link>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const db = await getDb();
  const today = todayJakarta();
  (await syncStatuses(db, today));
  const alerts = (await expiringToday(db, today));

  const sidebar = (
    <div className="flex h-full flex-col">
      <Brand />
      <NavLinks alerts={alerts.length} />
      <div className="mt-auto border-t border-border p-3">
        <form action={logoutAction}>
          <button className="btn-ghost w-full justify-start text-muted-foreground">Keluar ({user})</button>
        </form>
        <p className="px-3 pt-1 text-[11px] text-muted-foreground">Keluar otomatis setelah {idleMinutes()} menit tidak aktif.</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-border bg-sidebar lg:block">{sidebar}</aside>
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 pt-safe-t backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="flex h-14 items-center gap-2 px-4 sm:px-6">
        <Link href="/dashboard" className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-xs font-bold text-brand-foreground lg:hidden" aria-label="Beranda">CS</Link>
        <p className="text-sm text-muted-foreground">
          <span className="hidden sm:inline">Hari ini: </span>
          <span className="font-medium text-foreground">{formatTanggal(today)}</span>
          <span className="text-xs text-muted-foreground/80"> (WIB)</span>
        </p>
        <details className="relative ml-auto">
          <summary className="btn-ghost relative h-10 w-10 cursor-pointer list-none px-0 [&::-webkit-details-marker]:hidden" aria-label="Notifikasi">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 00-4-5.7V5a2 2 0 10-4 0v.3A6 6 0 006 11v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {alerts.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
                {alerts.length}
              </span>
            )}
          </summary>
          <div className="card absolute right-0 z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] p-3 text-sm shadow-lg">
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
      <BottomNav alerts={alerts.length} menu={sidebar} />
      <IdleLogout minutes={idleMinutes()} />
      <Toaster />
    </div>
  );
}

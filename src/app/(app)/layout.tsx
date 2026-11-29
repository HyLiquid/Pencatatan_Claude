import Link from "next/link";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { expiringToday, syncStatuses } from "@/lib/subscription";
import { formatTanggal, todayJakarta } from "@/lib/time";
import { logoutAction } from "@/app/actions";
import { NavLinks } from "@/components/nav";
import { MobileNavToggle, Toaster } from "@/components/client";

export const dynamic = "force-dynamic";

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-5 py-4">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-orange-600 text-sm font-bold text-white">CS</span>
      <span className="leading-tight">
        <span className="block text-sm font-bold text-slate-900">Claude Sharing</span>
        <span className="block text-[11px] text-slate-500">Management System</span>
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
      <div className="mt-auto border-t border-slate-200 p-3">
        <form action={logoutAction}>
          <button className="btn-ghost w-full justify-start">Keluar ({user})</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white lg:block">{sidebar}</aside>
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur sm:px-6">
        <MobileNavToggle>{sidebar}</MobileNavToggle>
        <p className="text-sm text-slate-500">
          <span className="hidden sm:inline">Hari ini: </span>
          <span className="font-medium text-slate-700">{formatTanggal(today)}</span>
          <span className="text-xs text-slate-400"> (WIB)</span>
        </p>
        <details className="relative ml-auto">
          <summary className="btn-ghost relative cursor-pointer list-none" aria-label="Notifikasi">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 00-4-5.7V5a2 2 0 10-4 0v.3A6 6 0 006 11v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {alerts.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
                {alerts.length}
              </span>
            )}
          </summary>
          <div className="card absolute right-0 z-40 mt-2 w-72 p-3 text-sm shadow-lg">
            <p className="mb-2 font-semibold">Pengingat hari ini</p>
            {alerts.length === 0 ? (
              <p className="text-slate-500">Tidak ada langganan yang berakhir hari ini.</p>
            ) : (
              <ul className="space-y-2">
                {alerts.map((a) => (
                  <li key={a.slot_id} className="rounded-lg bg-amber-50 px-3 py-2">
                    <Link href={`/pelanggan/${a.customer_id}`} className="font-medium hover:underline">
                      {a.customer_name}
                    </Link>
                    <p className="text-xs text-amber-800">
                      {a.slot_name} · berakhir {formatTanggal(a.final_end)} · perlu diperpanjang
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      <Toaster />
    </div>
  );
}

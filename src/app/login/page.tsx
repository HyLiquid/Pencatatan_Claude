"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { loginAction } from "@/app/actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(loginAction, {});
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(new URLSearchParams(window.location.search).get("alasan") === "idle");
  }, []);
  return (
    <main className="grid min-h-dvh place-items-center px-4 pb-safe-b pt-safe-t">
      <div className="card w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-pink-500 text-lg font-bold text-white shadow-lg shadow-orange-500/30">CS</span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Claude Sharing</h1>
            <p className="text-sm text-muted-foreground">Masuk sebagai pemilik usaha</p>
          </div>
        </div>
        {idle && !state.error && (
          <p className="mb-4 rounded-md border border-amber-600/20 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
            Anda keluar otomatis karena lama tidak aktif. Silakan masuk lagi.
          </p>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => action(fd));
          }}
        >
          <div>
            <label className="label" htmlFor="username">Username</label>
            <input id="username" name="username" className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" required />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
          </div>
          {state.error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/15 dark:text-red-400">{state.error}</p>}
          <button className="btn-primary w-full" disabled={pending}>
            {pending ? "Memproses…" : "Masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}

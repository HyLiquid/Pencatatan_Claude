"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { loginAction } from "@/app/actions";
import { LogoMark } from "@/components/logo";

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
          <LogoMark size={40} />
          <div>
            <h1 className="text-xl font-semibold text-foreground">Claude Sharing</h1>
            <p className="text-sm text-muted-foreground">Masuk sebagai pemilik usaha</p>
          </div>
        </div>
        {idle && !state.error && (
          <p className="mb-4 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">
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
          {state.error && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>}
          <button className="btn-primary w-full" disabled={pending}>
            {pending ? "Memproses…" : "Masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}

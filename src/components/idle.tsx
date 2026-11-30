"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/actions";

const KEY = "csms:last-activity";
const EVENTS = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"] as const;

/**
 * Keluar otomatis bila tidak ada aktivitas selama `minutes` menit.
 * Aktivitas dibagikan antar-tab lewat localStorage; saat aplikasi kembali dibuka
 * di HP (setelah di-background), waktu diam langsung diperiksa.
 */
export function IdleLogout({ minutes }: { minutes: number }) {
  const limit = minutes * 60_000;
  const warnAt = Math.max(limit - 60_000, limit * 0.8);
  const [left, setLeft] = useState<number | null>(null);
  const loggingOut = useRef(false);

  const last = () => {
    try {
      return Number(localStorage.getItem(KEY)) || Date.now();
    } catch {
      return Date.now();
    }
  };
  const touch = useCallback(() => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
  }, []);

  const logout = useCallback(async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
      localStorage.removeItem(KEY);
    } catch {}
    try {
      await logoutAction("idle");
    } catch {
      window.location.href = "/login?alasan=idle";
    }
  }, []);

  const check = useCallback(() => {
    const idle = Date.now() - last();
    if (idle >= limit) void logout();
    else if (idle >= warnAt) setLeft(Math.ceil((limit - idle) / 1000));
    else setLeft(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit, warnAt, logout]);

  useEffect(() => {
    touch();
    let lastWrite = 0;
    const onActivity = () => {
      // Abaikan aktivitas saat peringatan tampil, kecuali lewat tombol "Tetap masuk".
      if (Date.now() - lastWrite < 5_000) return;
      lastWrite = Date.now();
      if (Date.now() - last() < warnAt) touch();
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    const t = setInterval(check, 1_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check, touch]);

  if (left === null) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-black/50 p-4 sm:place-items-center" role="alertdialog" aria-modal="true" aria-labelledby="idle-title">
      <div className="card w-full max-w-sm space-y-4 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6">
        <div className="space-y-1.5">
          <h2 id="idle-title" className="text-lg font-semibold">Masih di sana?</h2>
          <p className="text-sm text-muted-foreground">
            Demi keamanan, Anda akan keluar otomatis dalam <b className="tabular-nums text-foreground">{left}</b> detik karena tidak ada aktivitas.
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={() => void logout()}>
            Keluar sekarang
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              touch();
              setLeft(null);
              // segarkan sesi di server
              void fetch("/api/ping", { cache: "no-store" });
            }}
          >
            Tetap masuk
          </button>
        </div>
      </div>
    </div>
  );
}

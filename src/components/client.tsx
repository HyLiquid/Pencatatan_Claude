"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/app/actions";
import { formatRupiah } from "@/lib/time";

type Action = (prev: ActionState, f: FormData) => Promise<ActionState>;

// ------------------------------------------------------------------ Modal

const ModalCtx = createContext<{ close: () => void } | null>(null);

export function Modal({
  trigger,
  triggerClassName = "btn-secondary btn-sm",
  title,
  children,
  wide,
}: {
  trigger: React.ReactNode;
  triggerClassName?: string;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => {
    ref.current?.close();
    setOpen(false);
  };
  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        {trigger}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        className={`sheet w-full max-w-full rounded-t-2xl border bg-background p-0 text-foreground shadow-xl sm:w-[calc(100%-2rem)] sm:rounded-xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background px-5 py-3">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <button type="button" onClick={close} className="btn-ghost btn-sm" aria-label="Tutup">
            ✕
          </button>
        </div>
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-left sm:pb-5">
          <ModalCtx.Provider value={{ close }}>{open && children}</ModalCtx.Provider>
        </div>
      </dialog>
    </>
  );
}

// ------------------------------------------------------------------ Form

function Submit({ label, className, pending }: { label: string; className: string; pending: boolean }) {
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? "Memproses…" : label}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  submitLabel = "Simpan",
  submitClassName = "btn-primary",
  confirm,
  className = "space-y-3",
  resetOnSuccess = false,
  inline = false,
  persistResult = false,
}: {
  action: Action;
  children?: React.ReactNode;
  submitLabel?: string;
  submitClassName?: string;
  confirm?: string;
  className?: string;
  resetOnSuccess?: boolean;
  inline?: boolean;
  persistResult?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const modal = useContext(ModalCtx);
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (!state.ts) return;
    if (state.ok) {
      toast(state.message || "Tersimpan.", "ok");
      if (resetOnSuccess) formRef.current?.reset();
      modal?.close();
    } else if (state.error && (inline || !modal)) {
      toast(state.error, "error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ts]);

  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(e) => {
        // Panggil action secara manual agar isian form tidak di-reset otomatis saat terjadi error.
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {!inline && state.error && modal && (
        <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-500/15 px-3 py-2 text-sm text-red-700 dark:text-red-400">
          {state.error}
        </p>
      )}
      <Submit label={submitLabel} className={submitClassName} pending={pending} />
      {persistResult && state.ts && (
        <p role="status" className={`rounded-lg px-3 py-2 text-sm ${!state.ok ? "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400" : state.message?.includes("gagal") ? "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300" : "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"}`}>
          {state.ok ? state.message : state.error}
        </p>
      )}
    </form>
  );
}

// ------------------------------------------------------------------ Toast

type ToastItem = { id: number; text: string; kind: "ok" | "error" };
let pushToast: ((t: ToastItem) => void) | null = null;

export function useToast() {
  return (text: string, kind: "ok" | "error") => pushToast?.({ id: Date.now() + Math.random(), text, kind });
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    pushToast = (t) => {
      setItems((s) => [...s, t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), t.kind === "error" ? 6000 : 3500);
    };
    return () => {
      pushToast = null;
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[55] flex flex-col items-center gap-2 px-4 lg:bottom-6">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto w-full max-w-md rounded-lg border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg ${
            t.kind === "ok" ? "" : "border-red-600/30 text-red-700 dark:text-red-400"
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Form transaksi baru

export interface PackageOpt {
  id: number;
  name: string;
  duration_months: number;
  duration_days: number;
  price: number;
}
export interface CustomerOpt {
  customer_id: number;
  customer_name: string;
  phone_number: string | null;
  status: string;
  slot_id: number | null;
  slot_label?: string | null;
  end_date: string | null;
}
export type SlotOpt = { slot_id: number; label: string; account_id: number; free: boolean };
export type AccountOpt = { account_id: number; account_name: string; free: number; total: number };

export function TransactionFields({
  packages,
  customers,
  slots,
  accounts,
  today,
  now,
  presetCustomerId,
}: {
  packages: PackageOpt[];
  customers: CustomerOpt[];
  slots: SlotOpt[];
  accounts: AccountOpt[];
  today: string;
  now: string;
  presetCustomerId?: number;
}) {
  const [accountId, setAccountId] = useState<string>("");
  const freeSlots = slots.filter((s) => s.free);
  const [mode, setMode] = useState<"new" | "existing">(presetCustomerId || customers.length === 0 ? (presetCustomerId ? "existing" : "new") : "new");
  const [customerId, setCustomerId] = useState<number | "">(presetCustomerId ?? "");
  const [durValue, setDurValue] = useState<string>("1");
  const [durUnit, setDurUnit] = useState<string>("hari");
  const [price, setPrice] = useState<string>("");
  const [paid, setPaid] = useState(true);
  const [old, setOld] = useState(false);
  const unitOf = (p: PackageOpt) =>
    p.duration_months > 0
      ? { v: p.duration_months, u: "bulan" }
      : p.duration_days % 7 === 0
        ? { v: p.duration_days / 7, u: "minggu" }
        : { v: p.duration_days, u: "hari" };
  const selected = customers.find((c) => c.customer_id === customerId);
  const holdsSlot = mode === "existing" && selected?.status === "aktif";

  return (
    <>
      {!presetCustomerId && (
        <div className="flex gap-2 rounded-lg bg-muted p-1 text-sm">
          {(["new", "existing"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`flex-1 rounded-md px-3 py-1.5 font-medium ${mode === m ? "bg-background shadow-sm" : "text-muted-foreground"}`}
            >
              {m === "new" ? "Pelanggan baru" : "Pelanggan lama / perpanjang"}
            </button>
          ))}
        </div>
      )}
      <input type="hidden" name="customer_mode" value={mode} />
      {mode === "new" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="customer_name">Nama pelanggan *</label>
            <input id="customer_name" name="customer_name" className="input" required />
          </div>
          <div>
            <label className="label" htmlFor="phone_number">No. HP / WhatsApp</label>
            <input id="phone_number" name="phone_number" className="input" inputMode="tel" />
          </div>
        </div>
      ) : (
        <div>
          <label className="label" htmlFor="customer_id">Pelanggan *</label>
          <select
            id="customer_id"
            name="customer_id"
            className="input"
            required
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : "")}
          >
            <option value="">— pilih pelanggan —</option>
            {customers.map((c) => (
              <option key={c.customer_id} value={c.customer_id}>
                {c.customer_name}
                {c.status === "aktif" ? ` (aktif, ${c.slot_label ?? "slot"}, s/d ${c.end_date})` : c.status === "berakhir" ? " (berakhir)" : ""}
              </option>
            ))}
          </select>
          {holdsSlot && (
            <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
              Perpanjangan: masa aktif baru disambung mulai {selected?.end_date} di Slot {selected?.slot_id}.
            </p>
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {packages.length > 0 && (
          <div className="sm:col-span-2">
            <p className="label">Isi cepat (opsional)</p>
            <div className="flex flex-wrap gap-1.5">
              {packages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="rounded-full border border-input px-2.5 py-1 text-xs hover:border-foreground/40 hover:bg-accent"
                  onClick={() => {
                    const d = unitOf(p);
                    setDurValue(String(d.v));
                    setDurUnit(d.u);
                    setPrice(String(p.price));
                  }}
                >
                  {p.name} · {formatRupiah(p.price)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div>
          <label className="label" htmlFor="duration_value">Durasi *</label>
          <div className="flex gap-2">
            <input
              id="duration_value"
              name="duration_value"
              type="number"
              min={1}
              className="input w-24"
              value={durValue}
              onChange={(e) => setDurValue(e.target.value)}
              required
            />
            <select name="duration_unit" aria-label="Satuan durasi" className="input" value={durUnit} onChange={(e) => setDurUnit(e.target.value)}>
              <option value="hari">hari</option>
              <option value="minggu">minggu</option>
              <option value="bulan">bulan</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="price">Harga dibayar (Rp) *</label>
          <input
            id="price"
            name="price"
            className="input"
            inputMode="numeric"
            placeholder="mis. 20000"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
            required
          />
          {price !== "" && <p className="mt-1 text-xs text-muted-foreground">{formatRupiah(Number(price))}</p>}
        </div>
        <div>
          <label className="label" htmlFor="purchase_date">Tanggal pembelian / bayar</label>
          <input id="purchase_date" name="purchase_date" type="date" className="input" defaultValue={today} required />
        </div>
        <div>
          <label className="label" htmlFor="purchase_time">Jam</label>
          <input id="purchase_time" name="purchase_time" type="time" className="input" defaultValue={now} required />
        </div>
        <div>
          <label className="label" htmlFor="payment_status">Status pembayaran</label>
          <select
            id="payment_status"
            name="payment_status"
            className="input"
            value={paid ? "lunas" : "belum_lunas"}
            onChange={(e) => {
              setPaid(e.target.value === "lunas");
              if (e.target.value !== "lunas") setOld(false);
            }}
          >
            <option value="lunas">Lunas</option>
            <option value="belum_lunas">Belum lunas</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="account_id">Akun Claude</label>
          <select
            id="account_id"
            name="account_id"
            className="input"
            value={accountId}
            disabled={holdsSlot && !old}
            onChange={(e) => setAccountId(e.target.value)}
          >
            <option value="">{holdsSlot && !old ? "Akun yang sama (perpanjangan)" : "Otomatis (akun mana saja)"}</option>
            {accounts.map((a) => (
              <option key={a.account_id} value={a.account_id}>
                {a.account_name} — kosong {a.free}/{a.total}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="slot_id">Slot</label>
          <select id="slot_id" name="slot_id" className="input" disabled={!paid || (holdsSlot && !old)} defaultValue="" key={accountId + String(old)}>
            <option value="">{holdsSlot && !old ? `${selected?.slot_label ?? "Slot sama"} (tetap)` : "Otomatis"}</option>
            {(old ? slots : holdsSlot ? [] : freeSlots)
              .filter((s) => !accountId || String(s.account_id) === accountId)
              .map((s) => (
                <option key={s.slot_id} value={s.slot_id}>
                  {s.label}
                </option>
              ))}
          </select>
        </div>
      </div>
      {paid && (
        <label className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <input type="checkbox" className="mt-0.5" checked={old} onChange={(e) => setOld(e.target.checked)} />
          <span>
            <b>Transaksi lama</b> — isi tanggal mulai sesuai catatan sebelumnya. Jika masa berlakunya sudah habis, transaksi hanya dicatat dan tidak memakai slot.
          </span>
        </label>
      )}
      {old && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="start_date">Tanggal mulai *</label>
            <input id="start_date" name="start_date" type="date" className="input" required />
          </div>
          <div>
            <label className="label" htmlFor="end_date">Tanggal berakhir (kosong = dihitung otomatis)</label>
            <input id="end_date" name="end_date" type="date" className="input" />
          </div>
        </div>
      )}
      {!paid && (
        <p className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          Transaksi belum lunas tidak menempati slot. Masa berlaku dihitung saat pembayaran dikonfirmasi.
        </p>
      )}
      {paid && !old && !holdsSlot && freeSlots.filter((s) => !accountId || String(s.account_id) === accountId).length === 0 && (
        <p className="rounded-lg bg-red-50 dark:bg-red-500/15 px-3 py-2 text-xs text-red-700 dark:text-red-400">
          Semua slot sedang terisi — transaksi pelanggan yang tidak aktif akan ditolak.
        </p>
      )}
      <div>
        <label className="label" htmlFor="notes">Catatan</label>
        <textarea id="notes" name="notes" rows={2} className="input" />
      </div>
    </>
  );
}

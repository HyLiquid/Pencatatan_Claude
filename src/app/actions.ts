"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth";
import { SESSION_COOKIE, authSecretProblem, sessionCookieOptions, signSession } from "@/lib/session";
import { MIN_PASSWORD_LENGTH, checkPassword, clearFailures, isWeakPassword, lockedFor, recordFailure } from "@/lib/login-guard";
import {
  BusinessError,
  cancelTransaction,
  confirmPayment,
  createTransaction,
  deleteTransaction,
  editTransaction,
  endSubscriptionNow,
  createAccount,
  updateAccount,
  logAudit,
  updateCustomer,
} from "@/lib/subscription";
import { isValidDate, timeJakarta, todayJakarta } from "@/lib/time";
import { importTransactions } from "@/lib/importer";

export type ActionState = { ok?: boolean; error?: string; message?: string; ts?: number };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const money = (f: FormData, k: string) => {
  const digits = str(f, k).replace(/[^\d]/g, "");
  return digits === "" ? NaN : Number(digits);
};
const int = (f: FormData, k: string) => {
  const v = str(f, k);
  return v === "" ? null : Number(v);
};

async function run(fn: () => Promise<string | void>): Promise<ActionState> {
  await requireUser();
  try {
    const message = (await fn()) || "Tersimpan.";
    revalidatePath("/", "layout");
    return { ok: true, message, ts: Date.now() };
  } catch (e) {
    if (e instanceof BusinessError) return { ok: false, error: e.message, ts: Date.now() };
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("UNIQUE constraint failed: hpp")) {
      return { ok: false, error: "HPP untuk akun dan periode tersebut sudah dicatat.", ts: Date.now() };
    }
    console.error(e);
    return { ok: false, error: "Terjadi kesalahan: " + msg, ts: Date.now() };
  }
}

function requireMoney(n: number, label = "Nominal") {
  if (!Number.isFinite(n) || n < 0) throw new BusinessError(`${label} tidak valid.`);
  return n;
}
function requireDate(d: string, label = "Tanggal") {
  if (!isValidDate(d)) throw new BusinessError(`${label} tidak valid.`);
  return d;
}

// ------------------------------------------------------------------ auth

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "unknown").trim().slice(0, 64);
}

export async function loginAction(_: ActionState, f: FormData): Promise<ActionState> {
  const username = str(f, "username").slice(0, 100);
  const password = String(f.get("password") ?? "").slice(0, 200);
  const secretProblem = authSecretProblem();
  if (secretProblem) return { ok: false, error: `Login dinonaktifkan: ${secretProblem} Isi di Vercel lalu Redeploy.` };
  const db = await getDb();
  if (!(await db.get("SELECT 1 FROM users LIMIT 1")))
    return { ok: false, error: "Akun pemilik belum dibuat. Isi ADMIN_USERNAME dan ADMIN_PASSWORD di Vercel lalu Redeploy." };

  const ip = await clientIp();
  const wait = await lockedFor(db, username, ip);
  if (wait > 0) {
    return { ok: false, error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(wait / 60_000)} menit.` };
  }
  const user = await checkPassword(db, username, password);
  if (!user) {
    await recordFailure(db, username, ip);
    await logAudit(db, "user", username || "-", "login_failed", `Login gagal dari ${ip}`);
    const left = await lockedFor(db, username, ip);
    return {
      ok: false,
      error: left > 0 ? `Terlalu banyak percobaan gagal. Login dikunci ${Math.ceil(left / 60_000)} menit.` : "Username atau password salah.",
    };
  }
  await clearFailures(db, username, ip);
  await logAudit(db, "user", user, "login", `Login dari ${ip}`);
  (await cookies()).set(SESSION_COOKIE, await signSession(user), sessionCookieOptions());
  // Password lemah/bawaan (mis. admin123) wajib diganti dulu.
  redirect(isWeakPassword(password) ? "/pengaturan?wajib_ganti=1" : "/dashboard");
}

export async function logoutAction(reason?: unknown) {
  (await cookies()).delete(SESSION_COOKIE);
  redirect(reason === "idle" ? "/login?alasan=idle" : "/login");
}

export async function changePasswordAction(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser();
  return run(async () => {
    const db = await getDb();
    const row = await db.get("SELECT * FROM users WHERE username=?", user) as { password_hash: string } | undefined;
    if (!row || !bcrypt.compareSync(String(f.get("current") ?? ""), row.password_hash))
      throw new BusinessError("Password lama salah.");
    const next = String(f.get("next") ?? "");
    if (isWeakPassword(next)) throw new BusinessError(`Password baru minimal ${MIN_PASSWORD_LENGTH} karakter dan tidak boleh password umum (mis. admin123).`);
    if (next === String(f.get("current") ?? "")) throw new BusinessError("Password baru harus berbeda dari password lama.");
    if (next !== String(f.get("confirm") ?? "")) throw new BusinessError("Konfirmasi password tidak sama.");
    await db.run("UPDATE users SET password_hash=? WHERE username=?", bcrypt.hashSync(next, 10), user);
    (await logAudit(db, "user", user, "edit", "Password diganti"));
    return "Password berhasil diganti.";
  });
}

// ------------------------------------------------------------------ transaksi

export async function createTransactionAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const mode = str(f, "customer_mode");
    const id = (await createTransaction(
      (await getDb()),
      {
        customerId: mode === "existing" ? int(f, "customer_id") : null,
        newCustomer: mode === "existing" ? null : { name: str(f, "customer_name"), phone: str(f, "phone_number") },
        durationValue: Number(str(f, "duration_value")),
        durationUnit: str(f, "duration_unit") || "hari",
        price: requireMoney(money(f, "price"), "Harga"),
        startDate: str(f, "start_date") || null,
        endDate: str(f, "end_date") || null,
        purchaseDate: str(f, "purchase_date") || todayJakarta(),
        purchaseTime: str(f, "purchase_time") || timeJakarta(),
        paid: str(f, "payment_status") === "lunas",
        slotId: int(f, "slot_id"),
        accountId: int(f, "account_id"),
        notes: str(f, "notes"),
      },
      todayJakarta(),
    ));
    return `Transaksi ${id} tersimpan.`;
  });
}

export async function endSubscriptionAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(f, "transaction_id");
    await endSubscriptionNow(await getDb(), id, todayJakarta());
    return "Langganan diakhiri, slot sekarang kosong.";
  });
}

export async function payTransactionAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(f, "transaction_id");
    (await confirmPayment(
      (await getDb()),
      id,
      {
        paidDate: requireDate(str(f, "paid_date") || todayJakarta(), "Tanggal bayar"),
        paidTime: str(f, "paid_time") || timeJakarta(),
        slotId: int(f, "slot_id"),
      },
      todayJakarta(),
    ));
    return `Transaksi ${id} ditandai lunas.`;
  });
}

export async function cancelTransactionAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(f, "transaction_id");
    (await cancelTransaction((await getDb()), id, str(f, "reason"), todayJakarta()));
    return `Transaksi ${id} dibatalkan.`;
  });
}

export async function deleteTransactionAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(f, "transaction_id");
    (await deleteTransaction((await getDb()), id, todayJakarta()));
    return `Transaksi ${id} dihapus.`;
  });
}

export async function editTransactionAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(f, "transaction_id");
    (await editTransaction(
      (await getDb()),
      id,
      {
        price: requireMoney(money(f, "price"), "Harga"),
        purchaseDate: str(f, "purchase_date"),
        purchaseTime: str(f, "purchase_time"),
        notes: str(f, "notes"),
        endDate: str(f, "end_date") || null,
      },
      todayJakarta(),
    ));
    return `Transaksi ${id} diperbarui.`;
  });
}

export async function updateCustomerAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    (await updateCustomer((await getDb()), Number(str(f, "customer_id")), {
      name: str(f, "customer_name"),
      phone: str(f, "phone_number"),
      notes: str(f, "notes"),
    }));
    return "Data pelanggan diperbarui.";
  });
}

// ------------------------------------------------------------------ HPP

export async function saveHppAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = int(f, "hpp_id");
    const accountId = int(f, "account_id");
    const acc = accountId ? await db.get<{ account_name: string }>("SELECT account_name FROM accounts WHERE account_id=?", accountId) : undefined;
    if (!acc) throw new BusinessError("Pilih akun Claude.");
    const account = acc.account_name;
    const period = str(f, "period");
    if (!/^\d{4}-\d{2}$/.test(period)) throw new BusinessError("Periode tidak valid.");
    const amount = requireMoney(money(f, "amount"));
    const date = requireDate(str(f, "payment_date"), "Tanggal pembayaran");
    const desc = str(f, "description") || null;
    if (id) {
      const before = await db.get("SELECT * FROM hpp WHERE hpp_id=?", id);
      await db.run("UPDATE hpp SET account_id=?, account_name=?, period=?, amount=?, payment_date=?, description=? WHERE hpp_id=?",
        accountId, account, period, amount, date, desc, id,
      );
      (await logAudit(db, "hpp", id, "edit", `Ubah HPP ${account} ${period}`, before, await db.get("SELECT * FROM hpp WHERE hpp_id=?", id)));
      return "HPP diperbarui.";
    }
    const r = await db.run("INSERT INTO hpp (account_id, account_name, period, amount, payment_date, description) VALUES (?, ?, ?, ?, ?, ?)", accountId, account, period, amount, date, desc);
    (await logAudit(db, "hpp", Number(r.lastInsertRowid), "create", `HPP ${account} ${period}`));
    return "HPP dicatat.";
  });
}

export async function deleteHppAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = Number(str(f, "hpp_id"));
    const before = await db.get("SELECT * FROM hpp WHERE hpp_id=?", id);
    await db.run("DELETE FROM hpp WHERE hpp_id=?", id);
    (await logAudit(db, "hpp", id, "delete", "HPP dihapus", before));
    return "HPP dihapus.";
  });
}

// ------------------------------------------------------------------ Biaya operasional

export async function saveExpenseAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = int(f, "expense_id");
    const category = str(f, "category");
    if (!category) throw new BusinessError("Kategori wajib diisi.");
    const amount = requireMoney(money(f, "amount"));
    const date = requireDate(str(f, "expense_date"));
    const desc = str(f, "description") || null;
    const accountId = int(f, "account_id"); // kosong = biaya umum
    if (id) {
      const before = await db.get("SELECT * FROM operational_expenses WHERE expense_id=?", id);
      await db.run("UPDATE operational_expenses SET expense_date=?, category=?, amount=?, description=?, account_id=? WHERE expense_id=?",
        date, category, amount, desc, accountId, id,
      );
      (await logAudit(db, "expense", id, "edit", `Ubah biaya ${category}`, before));
      return "Biaya diperbarui.";
    }
    const r = await db.run("INSERT INTO operational_expenses (expense_date, category, amount, description, account_id) VALUES (?, ?, ?, ?, ?)", date, category, amount, desc, accountId);
    (await logAudit(db, "expense", Number(r.lastInsertRowid), "create", `Biaya ${category}`));
    return "Biaya operasional dicatat.";
  });
}

export async function deleteExpenseAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = Number(str(f, "expense_id"));
    const before = await db.get("SELECT * FROM operational_expenses WHERE expense_id=?", id);
    await db.run("DELETE FROM operational_expenses WHERE expense_id=?", id);
    (await logAudit(db, "expense", id, "delete", "Biaya dihapus", before));
    return "Biaya dihapus.";
  });
}

// ------------------------------------------------------------------ Pengaturan

export async function savePackageAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = int(f, "id");
    const name = str(f, "name");
    const value = Number(str(f, "duration_value"));
    const unit = str(f, "duration_unit");
    const months = unit === "bulan" ? value : 0;
    const days = unit === "minggu" ? value * 7 : unit === "hari" ? value : 0;
    const price = requireMoney(money(f, "price"), "Harga");
    const active = str(f, "is_active") === "on" || str(f, "is_active") === "1" ? 1 : 0;
    if (!name) throw new BusinessError("Nama paket wajib diisi.");
    if (!Number.isInteger(value) || value < 1 || value > 365) throw new BusinessError("Durasi tidak valid.");
    if (id) {
      await db.run("UPDATE packages SET name=?, duration_months=?, duration_days=?, price=?, is_active=? WHERE id=?", name, months, days, price, active, id);
      (await logAudit(db, "package", id, "edit", `Ubah paket ${name}`));
      return "Paket diperbarui.";
    }
    const r = await db.run("INSERT INTO packages (name, duration_months, duration_days, price, is_active) VALUES (?, ?, ?, ?, 1)", name, months, days, price);
    (await logAudit(db, "package", Number(r.lastInsertRowid), "create", `Paket ${name}`));
    return "Paket ditambahkan.";
  });
}

export async function renameSlotAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = Number(str(f, "slot_id"));
    const name = str(f, "slot_name");
    if (!name) throw new BusinessError("Nama slot wajib diisi.");
    await db.run("UPDATE slots SET slot_name=? WHERE slot_id=?", name, id);
    (await logAudit(db, "slot", id, "edit", `Nama slot menjadi ${name}`));
    return "Nama slot diperbarui.";
  });
}

// ------------------------------------------------------------------ Import

export async function importAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const file = f.get("file");
    let text = str(f, "csv_text");
    if (file && typeof file !== "string" && file.size > 0) {
      if (file.size > 2_000_000) throw new BusinessError("File terlalu besar (maks. 2 MB).");
      text = await file.text();
    }
    if (!text.trim()) throw new BusinessError("Pilih file CSV atau tempel isinya.");
    const res = await importTransactions(await getDb(), text, todayJakarta());
    if (res.errors.length) {
      const detail = res.errors.slice(0, 8).map((e) => `baris ${e.line}: ${e.message}`).join("; ");
      const more = res.errors.length > 8 ? ` (+${res.errors.length - 8} lainnya)` : "";
      if (res.imported === 0) throw new BusinessError(`Tidak ada yang diimport. ${detail}${more}`);
      return `${res.imported} transaksi diimport, ${res.errors.length} gagal — ${detail}${more}`;
    }
    return `${res.imported} transaksi berhasil diimport.`;
  });
}

// ------------------------------------------------------------------ Akun Claude

export async function saveAccountAction(_: ActionState, f: FormData): Promise<ActionState> {
  return run(async () => {
    const db = await getDb();
    const id = int(f, "account_id");
    const name = str(f, "account_name");
    const capacity = Number(str(f, "capacity"));
    const notes = str(f, "notes");
    if (id) {
      await updateAccount(db, id, name, capacity, todayJakarta(), notes);
      return `${name} diperbarui (${capacity} slot).`;
    }
    await createAccount(db, name, capacity, notes);
    return `${name} ditambahkan dengan ${capacity} slot.`;
  });
}

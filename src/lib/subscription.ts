import type { DB } from "@/db";
import { addDays, addMonths, diffDays, isValidDate, nowJakarta } from "./time";


export class BusinessError extends Error {}

export type PaymentStatus = "lunas" | "belum_lunas";
export type SubStatus = "menunggu_pembayaran" | "aktif" | "berakhir" | "dibatalkan";
export type EffectiveStatus = SubStatus | "terjadwal";

export interface Transaction {
  transaction_id: string;
  customer_id: number;
  slot_id: number | null;
  account_id: number | null;
  package_id: number | null;
  package_name: string;
  duration_months: number;
  duration_days: number;
  price: number;
  type: "baru" | "perpanjangan";
  purchase_date: string;
  purchase_time: string;
  paid_at: string | null;
  start_date: string | null;
  end_date: string | null;
  payment_status: PaymentStatus;
  subscription_status: SubStatus;
  cancel_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  customer_id: number;
  customer_name: string;
  domicile: string | null;
  notes: string | null;
  created_at: string;
}

// ---------------------------------------------------------------- periode

/**
 * Periode aktif: mulai `start`, berakhir pada tanggal yang sama setelah durasi
 * (1 Hari: 29 Nov -> 30 Nov, 1 Minggu: 29 Nov -> 6 Des, 1 Bulan: 29 Nov -> 29 Des; 31 Okt + 1 bulan -> 30 Nov).
 * Tanggal berakhir adalah hari serah-terima: pelanggan lama masih diingatkan hari itu,
 * dan slot sudah boleh dipakai pelanggan baru mulai hari itu.
 */
export function computePeriod(start: string, months: number, days = 0) {
  if (days > 0) return { start, end: addDays(start, days) };
  return { start, end: addMonths(start, months) };
}

export type DurationUnit = "hari" | "minggu" | "bulan";

/** Ubah durasi (angka + satuan) menjadi bulan/hari serta nama paket, mis. "3 Hari". */
export function resolveDuration(value: number, unit: string) {
  if (!Number.isInteger(value) || value < 1 || value > 1000) throw new BusinessError("Durasi tidak valid.");
  if (unit === "bulan") {
    if (value > 36) throw new BusinessError("Durasi maksimal 36 bulan.");
    return { months: value, days: 0, name: `${value} Bulan` };
  }
  if (unit === "minggu") return { months: 0, days: value * 7, name: `${value} Minggu` };
  if (unit === "hari") return { months: 0, days: value, name: `${value} Hari` };
  throw new BusinessError("Satuan durasi harus hari, minggu, atau bulan.");
}

export function effectiveStatus(
  t: Pick<Transaction, "payment_status" | "subscription_status" | "start_date" | "end_date">,
  today: string,
): EffectiveStatus {
  if (t.subscription_status === "dibatalkan") return "dibatalkan";
  if (t.payment_status !== "lunas" || !t.start_date || !t.end_date) return "menunggu_pembayaran";
  if (t.end_date < today) return "berakhir";
  if (t.start_date > today) return "terjadwal";
  return "aktif";
}

// ---------------------------------------------------------------- util

export async function logAudit(
  db: DB,
  entity: string,
  entityId: string | number,
  action: string,
  summary: string,
  before?: unknown,
  after?: unknown,
) {
  await db.run(`INSERT INTO audit_logs (entity, entity_id, action, summary, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`, 
    entity,
    String(entityId),
    action,
    summary,
    before === undefined ? null : JSON.stringify(before),
    after === undefined ? null : JSON.stringify(after),
    nowJakarta(),
  );
}

async function nextTransactionId(db: DB, purchaseDate: string) {
  const prefix = `TRX-${purchaseDate.replace(/-/g, "")}-`;
  const row = await db.get("SELECT transaction_id FROM transactions WHERE transaction_id LIKE ? ORDER BY transaction_id DESC LIMIT 1", prefix + "%") as { transaction_id: string } | undefined;
  const n = row ? Number(row.transaction_id.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(4, "0");
}

export async function getTransaction(db: DB, id: string) {
  return await db.get("SELECT * FROM transactions WHERE transaction_id = ?", id) as Transaction | undefined;
}

/**
 * Tandai transaksi lunas yang masa berlakunya sudah lewat sebagai "berakhir" & sinkronkan status slot.
 *
 * Kolom yang ditulis di sini (transactions.subscription_status aktif/berakhir dan slots.status) hanya
 * salinan untuk arsip/backup: tampilan dan aturan bisnis selalu menghitung status dari tanggal hari ini
 * (effectiveStatus, getSlotsOverview). Karena itu fungsi ini tidak perlu dijalankan di setiap halaman.
 */
export async function syncStatuses(db: DB, today: string) {
  await db.run("UPDATE transactions SET subscription_status='berakhir' WHERE subscription_status='aktif' AND end_date < ?", today);
  await db.run("UPDATE transactions SET subscription_status='aktif' WHERE subscription_status='berakhir' AND payment_status='lunas' AND end_date >= ?", today);
  const [overview, stored] = await Promise.all([
    getSlotsOverview(db, today),
    db.all<{ slot_id: number; status: string }>("SELECT slot_id, status FROM slots WHERE is_active = 1"),
  ]);
  const current = new Map(stored.map((x) => [x.slot_id, x.status]));
  // Hanya tulis slot yang statusnya benar-benar berubah.
  for (const s of overview)
    if (current.get(s.slot_id) !== s.status) await db.run("UPDATE slots SET status=? WHERE slot_id=?", s.status, s.slot_id);
}

const syncState = globalThis as unknown as { __statusSyncedDay?: string };

/**
 * Sinkronisasi status paling banyak sekali per hari per instance server (dipakai layout setelah respons terkirim).
 * Setiap perubahan data (buat/bayar/batal/edit) tetap memanggil syncStatuses langsung.
 */
export async function syncStatusesOncePerDay(db: DB, today: string) {
  if (syncState.__statusSyncedDay === today) return;
  syncState.__statusSyncedDay = today;
  try {
    await syncStatuses(db, today);
  } catch (e) {
    syncState.__statusSyncedDay = undefined; // coba lagi di permintaan berikutnya
    throw e;
  }
}

// ---------------------------------------------------------------- akun & slot

export interface Account {
  account_id: number;
  account_name: string;
  capacity: number;
  notes: string | null;
}

export interface SlotInfo {
  slot_id: number;
  account_id: number;
  account_name: string;
  slot_no: number;
  slot_name: string;
  /** Label lengkap, mis. "Akun 5 User · Slot 2". */
  label: string;
}

export async function listAccounts(db: DB): Promise<Account[]> {
  return db.all<Account>("SELECT account_id, account_name, capacity, notes FROM accounts ORDER BY account_id");
}

/** Slot aktif semua akun, urut per akun lalu nomor slot. */
export async function listSlots(db: DB, accountId?: number | null): Promise<SlotInfo[]> {
  const rows = await db.all<Omit<SlotInfo, "label">>(
    `SELECT s.slot_id, s.account_id, a.account_name, s.slot_no, s.slot_name FROM slots s
     JOIN accounts a ON a.account_id = s.account_id
     WHERE s.is_active = 1 ${accountId ? "AND s.account_id = ?" : ""}
     ORDER BY s.account_id, s.slot_no`,
    ...(accountId ? [accountId] : []),
  );
  return rows.map((r) => ({ ...r, label: `${r.account_name} · ${r.slot_name}` }));
}

async function slotInfo(db: DB, slotId: number) {
  const r = await db.get<Omit<SlotInfo, "label"> & { is_active: number }>(
    `SELECT s.slot_id, s.account_id, a.account_name, s.slot_no, s.slot_name, s.is_active FROM slots s
     LEFT JOIN accounts a ON a.account_id = s.account_id WHERE s.slot_id = ?`,
    slotId,
  );
  return r ? { ...r, label: `${r.account_name} · ${r.slot_name}` } : undefined;
}

type LiveTransaction = Transaction & { customer_name: string; domicile: string | null };

/**
 * Transaksi lunas & tidak dibatalkan yang masih berlaku (end_date >= today) di SEMUA slot sekaligus,
 * termasuk perpanjangan terjadwal, dikelompokkan per slot (urut tanggal mulai). Satu query untuk semua slot.
 */
async function liveTransactionsBySlot(db: DB, today: string) {
  const rows = await db.all<LiveTransaction>(
    `SELECT t.*, c.customer_name, c.domicile FROM transactions t
       JOIN customers c ON c.customer_id = t.customer_id
       WHERE t.slot_id IS NOT NULL AND t.payment_status='lunas' AND t.subscription_status != 'dibatalkan'
         AND t.end_date >= ?
       ORDER BY t.slot_id, t.start_date ASC`,
    today,
  );
  const bySlot = new Map<number, LiveTransaction[]>();
  for (const r of rows) {
    const list = bySlot.get(r.slot_id!);
    if (list) list.push(r);
    else bySlot.set(r.slot_id!, [r]);
  }
  return bySlot;
}

export type SlotStatus = "tersedia" | "terisi" | "akan_berakhir";

export interface SlotOverview {
  slot_id: number;
  slot_name: string;
  account_id: number;
  account_name: string;
  slot_no: number;
  label: string;
  status: SlotStatus;
  customer_id: number | null;
  customer_name: string | null;
  domicile: string | null;
  current_start: string | null;
  current_end: string | null;
  final_end: string | null; // termasuk perpanjangan terjadwal
  days_left: number | null;
  transaction_id: string | null;
}

/** Kondisi semua slot aktif hari ini. Dua query (slot + transaksi berlaku), berapa pun jumlah slotnya. */
export async function getSlotsOverview(db: DB, today: string): Promise<SlotOverview[]> {
  const [slots, liveBySlot] = await Promise.all([listSlots(db), liveTransactionsBySlot(db, today)]);
  return slots.map((s) => summarizeSlot(s, liveBySlot.get(s.slot_id) ?? [], today));
}

/** Tentukan status satu slot dari transaksi yang masih berlaku di slot itu (urut tanggal mulai). */
function summarizeSlot(s: SlotInfo, live: LiveTransaction[], today: string): SlotOverview {
  const base = {
    slot_id: s.slot_id,
    slot_name: s.slot_name,
    account_id: s.account_id,
    account_name: s.account_name,
    slot_no: s.slot_no,
    label: s.label,
  };
  if (live.length === 0) {
    return {
      ...base,
      status: "tersedia",
      customer_id: null,
      customer_name: null,
      domicile: null,
      current_start: null,
      current_end: null,
      final_end: null,
      days_left: null,
      transaction_id: null,
    };
  }
  // Pelanggan yang benar-benar memakai slot sekarang: periode berjalan (end > today) diutamakan,
  // lalu yang berakhir hari ini, lalu yang terjadwal berikutnya.
  const current =
    [...live].reverse().find((t) => t.start_date! <= today && t.end_date! > today) ??
    live.find((t) => t.start_date! <= today) ??
    live[0];
  const mine = live.filter((t) => t.customer_id === current.customer_id);
  const finalEnd = mine.reduce((m, t) => (t.end_date! > m ? t.end_date! : m), current.end_date!);
  return {
    ...base,
    status: finalEnd === today ? "akan_berakhir" : "terisi",
    customer_id: current.customer_id,
    customer_name: current.customer_name,
    domicile: current.domicile,
    current_start: current.start_date,
    current_end: current.end_date,
    final_end: finalEnd,
    days_left: diffDays(today, finalEnd),
    transaction_id: current.transaction_id,
  };
}

/** Cek apakah slot dipakai pelanggan LAIN pada periode [start, end]. */
async function slotConflict(db: DB, slotId: number, start: string, end: string, customerId: number) {
  return await db.get(`SELECT t.transaction_id, c.customer_name FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
       WHERE t.slot_id = ? AND t.customer_id != ? AND t.payment_status='lunas'
         AND t.subscription_status != 'dibatalkan' AND t.start_date < ? AND t.end_date > ?
       LIMIT 1`, slotId, customerId, end, start) as { transaction_id: string; customer_name: string } | undefined;
}

/** Transaksi lunas terakhir pelanggan (berdasar tanggal akhir terjauh). */
export async function latestPaidTransaction(db: DB, customerId: number, excludeId?: string) {
  return await db.get(`SELECT * FROM transactions WHERE customer_id=? AND payment_status='lunas'
         AND subscription_status != 'dibatalkan' AND transaction_id != ?
       ORDER BY end_date DESC LIMIT 1`, customerId, excludeId ?? "") as Transaction | undefined;
}

export async function availableSlotIds(db: DB, today: string, accountId?: number | null): Promise<number[]> {
  // Slot yang pelanggannya berakhir hari ini sudah boleh dipakai pelanggan baru.
  return (await getSlotsOverview(db, today))
    .filter((s) => s.status !== "terisi" && (!accountId || s.account_id === accountId))
    .map((s) => s.slot_id);
}

// ---------------------------------------------------------------- pelanggan

export async function createCustomer(db: DB, name: string, domicile?: string | null, notes?: string | null) {
  const n = name.trim();
  if (!n) throw new BusinessError("Nama pelanggan wajib diisi.");
  const r = await db.run("INSERT INTO customers (customer_name, domicile, notes, created_at) VALUES (?, ?, ?, ?)", n, domicile?.trim() || null, notes?.trim() || null, nowJakarta());
  const id = Number(r.lastInsertRowid);
  await logAudit(db, "customer", id, "create", `Pelanggan baru: ${n}`);
  return id;
}

export async function updateCustomer(db: DB, id: number, data: { name: string; domicile?: string | null; notes?: string | null }) {
  const before = await db.get("SELECT * FROM customers WHERE customer_id=?", id) as Customer | undefined;
  if (!before) throw new BusinessError("Pelanggan tidak ditemukan.");
  if (!data.name.trim()) throw new BusinessError("Nama pelanggan wajib diisi.");
  await db.run("UPDATE customers SET customer_name=?, domicile=?, notes=? WHERE customer_id=?", 
    data.name.trim(),
    data.domicile?.trim() || null,
    data.notes?.trim() || null,
    id,
  );
  const after = await db.get("SELECT * FROM customers WHERE customer_id=?", id);
  await logAudit(db, "customer", id, "edit", `Ubah data pelanggan ${before.customer_name}`, before, after);
}

// ---------------------------------------------------------------- transaksi

export interface NewTransactionInput {
  customerId?: number | null;
  newCustomer?: { name: string; domicile?: string | null } | null;
  /** Durasi manual (dipakai jika diisi): angka + satuan hari/minggu/bulan. */
  durationValue?: number | null;
  durationUnit?: string | null;
  /** Atau pilih paket tersimpan. */
  packageId?: number | null;
  customDays?: number | null;
  price?: number | null;
  purchaseDate: string;
  purchaseTime: string;
  paid: boolean;
  slotId?: number | null;
  /** Akun Claude yang diinginkan (opsional; kosong = slot kosong di akun mana saja). */
  accountId?: number | null;
  notes?: string | null;
  /** Opsional (transaksi lama / import). */
  startDate?: string | null;
  endDate?: string | null;
}

export interface PayInput {
  paidDate: string;
  paidTime: string;
  slotId?: number | null;
  accountId?: number | null;
  /** Untuk import transaksi lama: pakai tanggal mulai/berakhir persis seperti catatan lama. */
  startDate?: string | null;
  endDate?: string | null;
}

/** Tandai transaksi lunas paling awal pelanggan sebagai "baru", sisanya "perpanjangan". */
async function recalcTypes(db: DB, customerId: number) {
  const first = await db.get<{ transaction_id: string }>(
    `SELECT transaction_id FROM transactions WHERE customer_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan'
     ORDER BY start_date, transaction_id LIMIT 1`,
    customerId,
  );
  if (!first) return;
  await db.run(
    `UPDATE transactions SET type = CASE WHEN transaction_id=? THEN 'baru' ELSE 'perpanjangan' END
     WHERE customer_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan'`,
    first.transaction_id,
    customerId,
  );
}

/**
 * Konfirmasi pembayaran: menetapkan masa berlaku dan slot. Dijalankan di dalam db.tx oleh pemanggil.
 * - Transaksi yang masa berlakunya SUDAH HABIS (transaksi lama sebelum ada sistem) cukup dicatat:
 *   tidak memakai slot dan tidak dicek bentrok.
 * - Pelanggan yang masih aktif: periode baru disambung dari tanggal berakhir sebelumnya di slot yang sama.
 */
async function applyPayment(db: DB, trx: Transaction, pay: PayInput, today: string) {
  if (trx.subscription_status === "dibatalkan") throw new BusinessError("Transaksi sudah dibatalkan.");
  if (trx.payment_status === "lunas") throw new BusinessError("Transaksi sudah lunas.");
  if (!isValidDate(pay.paidDate)) throw new BusinessError("Tanggal pembayaran tidak valid.");
  if (pay.startDate && !isValidDate(pay.startDate)) throw new BusinessError("Tanggal mulai tidak valid.");
  if (pay.startDate && pay.endDate && (!isValidDate(pay.endDate) || pay.endDate < pay.startDate))
    throw new BusinessError("Tanggal berakhir tidak valid.");

  // Periode sebelumnya milik pelanggan ini yang dimulai sebelum/pada tanggal acuan.
  const ref = pay.startDate || pay.paidDate;
  const prev = await db.get<Transaction>(
    `SELECT * FROM transactions WHERE customer_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan'
       AND transaction_id != ? AND start_date <= ? ORDER BY end_date DESC LIMIT 1`,
    trx.customer_id,
    trx.transaction_id,
    ref,
  );

  let start: string;
  if (pay.startDate) start = pay.startDate;
  else if (prev && prev.end_date! > pay.paidDate) start = prev.end_date!; // masih aktif -> disambung
  else start = pay.paidDate;
  const end = pay.startDate && pay.endDate ? pay.endDate : computePeriod(start, trx.duration_months, trx.duration_days).end;
  const previousEnd = prev?.end_date ?? null;

  const wantedAccount = pay.accountId || trx.account_id || null;
  if (wantedAccount && !(await db.get("SELECT 1 FROM accounts WHERE account_id=?", wantedAccount)))
    throw new BusinessError("Akun tidak ditemukan.");
  const chosen = pay.slotId ? await slotInfo(db, pay.slotId) : undefined;
  if (pay.slotId && !chosen) throw new BusinessError("Slot tidak ditemukan.");

  let slotId: number | null;
  let accountId: number | null;
  if (end <= today) {
    // Transaksi lama yang sudah selesai: cukup dicatat, tidak dihitung memakai slot.
    slotId = chosen?.slot_id ?? null;
    accountId = chosen?.account_id ?? wantedAccount ?? prev?.account_id ?? null;
  } else {
    const free = async (id: number) => !(await slotConflict(db, id, start, end, trx.customer_id));
    if (chosen) {
      if (!chosen.is_active) throw new BusinessError(`${chosen.label} sudah tidak aktif.`);
      const c = await slotConflict(db, chosen.slot_id, start, end, trx.customer_id);
      if (c) throw new BusinessError(`${chosen.label} masih dipakai ${c.customer_name} pada periode tersebut.`);
      slotId = chosen.slot_id;
    } else {
      const slots = await listSlots(db, wantedAccount);
      const activeIds = new Set(slots.map((x) => x.slot_id));
      const preferPrev = prev?.slot_id && activeIds.has(prev.slot_id) ? [prev.slot_id] : [];
      let candidate: number | null = null;
      for (const id of [...preferPrev, ...slots.map((x) => x.slot_id)]) if (await free(id)) { candidate = id; break; }
      if (!candidate) {
        const accName = wantedAccount ? (await db.get<{ account_name: string }>("SELECT account_name FROM accounts WHERE account_id=?", wantedAccount))?.account_name : null;
        throw new BusinessError(
          accName
            ? `Semua slot ${accName} masih terisi. Pilih akun lain atau tunggu slot kosong.`
            : `Semua slot (${slots.length}/${slots.length}) masih terisi. Transaksi ditolak.`,
        );
      }
      slotId = candidate;
    }
    accountId = (await slotInfo(db, slotId))!.account_id;
  }

  const now = nowJakarta();
  await db.run(
    `UPDATE transactions SET payment_status='lunas', subscription_status=?, paid_at=?, start_date=?, end_date=?,
       slot_id=?, account_id=?, updated_at=? WHERE transaction_id=?`,
    end < today ? "berakhir" : "aktif",
    `${pay.paidDate} ${pay.paidTime}`,
    start,
    end,
    slotId,
    accountId,
    now,
    trx.transaction_id,
  );
  if (slotId) {
    await db.run(
      `INSERT INTO subscription_history (customer_id, transaction_id, slot_id, previous_end_date, new_start_date, new_end_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      trx.customer_id, trx.transaction_id, slotId, previousEnd, start, end, now,
    );
  }
  await recalcTypes(db, trx.customer_id);
  await logAudit(
    db, "transaction", trx.transaction_id, "pay",
    `Pembayaran lunas, ${slotId ? (await slotInfo(db, slotId))!.label : "tanpa slot (transaksi lama)"}, ${start} s/d ${end}`,
    trx, await getTransaction(db, trx.transaction_id),
  );
}

export async function createTransaction(db: DB, input: NewTransactionInput, today: string): Promise<string> {
  return db.tx(async (db) => {
    if (!isValidDate(input.purchaseDate)) throw new BusinessError("Tanggal pembelian tidak valid.");
    if (!/^\d{2}:\d{2}$/.test(input.purchaseTime)) throw new BusinessError("Jam transaksi tidak valid.");
    type Pkg = { id: number | null; name: string; duration_months: number; duration_days: number; price: number };
    let pkg: Pkg | undefined;
    if (input.durationValue != null || input.customDays != null) {
      const d = input.durationValue != null
        ? resolveDuration(Number(input.durationValue), input.durationUnit ?? "hari")
        : resolveDuration(Number(input.customDays), "hari");
      pkg = { id: null, name: d.name, duration_months: d.months, duration_days: d.days, price: input.price ?? 0 };
    } else {
      if (!input.packageId) throw new BusinessError("Isi durasi paket.");
      pkg = await db.get<Pkg>("SELECT * FROM packages WHERE id=?", input.packageId);
    }
    if (!pkg) throw new BusinessError("Paket tidak ditemukan.");
    const price = input.price ?? pkg.price;
    if (!Number.isFinite(price) || price < 0) throw new BusinessError("Harga tidak valid.");

    let customerId = input.customerId ?? null;
    if (customerId) {
      if (!await db.get("SELECT 1 FROM customers WHERE customer_id=?", customerId))
        throw new BusinessError("Pelanggan tidak ditemukan.");
    }

    const prev = customerId ? await latestPaidTransaction(db, customerId) : undefined;
    const holdsSlot = !!prev && prev.end_date! > today;
    // Transaksi belum lunas dari pelanggan yang tidak sedang menempati slot ditolak bila ketiga slot masih terisi.
    // (Transaksi lunas dicek saat penetapan slot, sehingga transaksi lama yang sudah selesai tetap bisa dicatat.)
    if (input.accountId && !(await db.get("SELECT 1 FROM accounts WHERE account_id=?", input.accountId)))
      throw new BusinessError("Akun tidak ditemukan.");
    if (!input.paid && !holdsSlot && (await availableSlotIds(db, today, input.accountId)).length === 0) {
      throw new BusinessError("Semua slot masih terisi. Transaksi baru ditolak.");
    }

    if (!customerId) {
      if (!input.newCustomer?.name?.trim()) throw new BusinessError("Pilih pelanggan atau isi nama pelanggan baru.");
      customerId = await createCustomer(db, input.newCustomer.name, input.newCustomer.domicile);
    }

    const pending = await db.get("SELECT transaction_id FROM transactions WHERE customer_id=? AND payment_status='belum_lunas' AND subscription_status!='dibatalkan'", customerId) as { transaction_id: string } | undefined;
    if (pending) throw new BusinessError(`Pelanggan masih punya transaksi belum lunas (${pending.transaction_id}).`);

    const hasHistory = !!await db.get("SELECT 1 FROM transactions WHERE customer_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan'", customerId);

    const id = await nextTransactionId(db, input.purchaseDate);
    const now = nowJakarta();
    await db.run(`INSERT INTO transactions (transaction_id, customer_id, slot_id, account_id, package_id, package_name, duration_months, duration_days, price, type,
         purchase_date, purchase_time, payment_status, subscription_status, notes, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'belum_lunas', 'menunggu_pembayaran', ?, ?, ?)`, 
      id,
      customerId,
      input.accountId ?? (holdsSlot ? prev!.account_id : null),
      pkg.id,
      pkg.name,
      pkg.duration_months,
      pkg.duration_days,
      Math.round(price),
      hasHistory ? "perpanjangan" : "baru",
      input.purchaseDate,
      input.purchaseTime,
      input.notes?.trim() || null,
      now,
      now,
    );
    await logAudit(db, "transaction", id, "create", `Transaksi ${hasHistory ? "perpanjangan" : "baru"} ${pkg.name}`);

    if (input.paid) {
      await applyPayment(db, (await getTransaction(db, id))!, {
        paidDate: input.purchaseDate,
        paidTime: input.purchaseTime,
        slotId: input.slotId,
        accountId: input.accountId,
        startDate: input.startDate,
        endDate: input.endDate,
      }, today);
    }
    await syncStatuses(db, today);
    return id;
  });
}

export async function confirmPayment(db: DB, transactionId: string, pay: PayInput, today: string) {
  await db.tx(async (db) => {
    const trx = await getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    await applyPayment(db, trx, pay, today);
    await syncStatuses(db, today);
  });
}

export async function cancelTransaction(db: DB, transactionId: string, reason: string, today: string) {
  await db.tx(async (db) => {
    const trx = await getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.subscription_status === "dibatalkan") throw new BusinessError("Transaksi sudah dibatalkan.");
    if (!reason.trim()) throw new BusinessError("Alasan pembatalan wajib diisi.");
    if (trx.payment_status === "lunas") {
      const later = await db.get(`SELECT transaction_id FROM transactions WHERE customer_id=? AND payment_status='lunas'
             AND subscription_status!='dibatalkan' AND start_date > ? LIMIT 1`, trx.customer_id, trx.start_date) as { transaction_id: string } | undefined;
      if (later)
        throw new BusinessError(`Batalkan dulu perpanjangan setelahnya (${later.transaction_id}).`);
    }
    await db.run("UPDATE transactions SET subscription_status='dibatalkan', cancel_reason=?, updated_at=? WHERE transaction_id=?", reason.trim(), nowJakarta(), transactionId);
    await logAudit(db, "transaction", transactionId, "cancel", `Dibatalkan: ${reason.trim()}`, trx, await getTransaction(db, transactionId));
    await syncStatuses(db, today);
  });
}

export async function deleteTransaction(db: DB, transactionId: string, today: string) {
  await db.tx(async (db) => {
    const trx = await getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.payment_status === "lunas")
      throw new BusinessError("Transaksi lunas tidak boleh dihapus. Gunakan pembatalan agar riwayat tetap tersimpan.");
    await db.run("DELETE FROM transactions WHERE transaction_id=?", transactionId);
    await logAudit(db, "transaction", transactionId, "delete", "Transaksi belum lunas dihapus", trx);
    await syncStatuses(db, today);
  });
}

export interface EditTransactionInput {
  price: number;
  purchaseDate: string;
  purchaseTime: string;
  notes?: string | null;
  endDate?: string | null; // hanya untuk transaksi lunas
}

export async function editTransaction(db: DB, transactionId: string, input: EditTransactionInput, today: string) {
  await db.tx(async (db) => {
    const trx = await getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.subscription_status === "dibatalkan") throw new BusinessError("Transaksi dibatalkan tidak dapat diubah.");
    if (!Number.isFinite(input.price) || input.price < 0) throw new BusinessError("Harga tidak valid.");
    if (!isValidDate(input.purchaseDate)) throw new BusinessError("Tanggal pembelian tidak valid.");
    if (!/^\d{2}:\d{2}$/.test(input.purchaseTime)) throw new BusinessError("Jam tidak valid.");

    let endDate = trx.end_date;
    if (trx.payment_status === "lunas" && input.endDate && input.endDate !== trx.end_date) {
      if (!isValidDate(input.endDate)) throw new BusinessError("Tanggal berakhir tidak valid.");
      if (input.endDate < trx.start_date!) throw new BusinessError("Tanggal berakhir tidak boleh sebelum tanggal mulai.");
      const next = await db.get(`SELECT start_date FROM transactions WHERE customer_id=? AND payment_status='lunas'
             AND subscription_status!='dibatalkan' AND start_date > ? ORDER BY start_date LIMIT 1`, trx.customer_id, trx.start_date) as { start_date: string } | undefined;
      if (next && input.endDate > next.start_date)
        throw new BusinessError("Tanggal berakhir bertabrakan dengan periode perpanjangan berikutnya.");
      const c = await slotConflict(db, trx.slot_id!, trx.start_date!, input.endDate, trx.customer_id);
      if (c) throw new BusinessError(`Slot ${trx.slot_id} bentrok dengan ${c.customer_name}.`);
      endDate = input.endDate;
    }

    await db.run(`UPDATE transactions SET price=?, purchase_date=?, purchase_time=?, notes=?, end_date=?, updated_at=? WHERE transaction_id=?`, Math.round(input.price), input.purchaseDate, input.purchaseTime, input.notes?.trim() || null, endDate, nowJakarta(), transactionId);
    if (endDate !== trx.end_date) {
      await db.run("UPDATE subscription_history SET new_end_date=? WHERE transaction_id=?", endDate, transactionId);
    }
    await logAudit(db, "transaction", transactionId, "edit", "Ubah data transaksi", trx, await getTransaction(db, transactionId));
    await syncStatuses(db, today);
  });
}

// ---------------------------------------------------------------- query bantu

export interface CustomerSummary extends Customer {
  slot_id: number | null;
  slot_label: string | null;
  account_id: number | null;
  start_date: string | null;
  end_date: string | null;
  status: "aktif" | "berakhir" | "menunggu_pembayaran" | "belum_ada";
  ends_today: boolean;
  total_spent: number;
  trx_count: number;
}

/**
 * Daftar pelanggan beserta ringkasan langganannya. Jumlah query tetap (5, berjalan paralel)
 * berapa pun jumlah pelanggannya. Isi `customerId` untuk satu pelanggan saja (halaman detail).
 */
export async function listCustomers(db: DB, today: string, customerId?: number): Promise<CustomerSummary[]> {
  const only = customerId != null ? " WHERE customer_id = ?" : "";
  const onlyAnd = customerId != null ? " AND customer_id = ?" : "";
  const args = customerId != null ? [customerId] : [];
  type PaidRow = Pick<Transaction, "transaction_id" | "customer_id" | "slot_id" | "account_id" | "start_date" | "end_date">;
  const [customers, slotsAll, paid, agg] = await Promise.all([
    db.all<Customer>(`SELECT * FROM customers${only} ORDER BY customer_name COLLATE NOCASE`, ...args),
    listSlotsAll(db),
    // Semua periode lunas yang tidak dibatalkan; urutan sama dengan latestPaidTransaction (end_date terjauh dulu).
    db.all<PaidRow>(
      `SELECT transaction_id, customer_id, slot_id, account_id, start_date, end_date FROM transactions
       WHERE payment_status='lunas' AND subscription_status!='dibatalkan'${onlyAnd}
       ORDER BY customer_id, end_date DESC`,
      ...args,
    ),
    db.all<{ customer_id: number; n: number; s: number; pending: number }>(
      `SELECT customer_id, COUNT(*) n,
              COALESCE(SUM(CASE WHEN payment_status='lunas' AND subscription_status!='dibatalkan' THEN price END),0) s,
              MAX(CASE WHEN payment_status='belum_lunas' AND subscription_status!='dibatalkan' THEN 1 ELSE 0 END) pending
       FROM transactions${only} GROUP BY customer_id`,
      ...args,
    ),
  ]);
  const labels = new Map(slotsAll.map((x) => [x.slot_id, x.label]));
  const aggBy = new Map(agg.map((a) => [a.customer_id, a]));
  const paidBy = new Map<number, PaidRow[]>();
  for (const t of paid) {
    const list = paidBy.get(t.customer_id);
    if (list) list.push(t);
    else paidBy.set(t.customer_id, [t]);
  }
  return customers.map((c): CustomerSummary => {
    const mine = paidBy.get(c.customer_id) ?? [];
    const last = mine[0]; // end_date terjauh
    // Periode yang sedang berjalan hari ini (tanggal mulai paling akhir).
    let current: PaidRow | undefined;
    for (const t of mine)
      if (t.start_date! <= today && t.end_date! >= today && (!current || t.start_date! > current.start_date!)) current = t;
    const a = aggBy.get(c.customer_id);
    const active = !!last && last.end_date! >= today;
    return {
      ...c,
      slot_id: active ? last!.slot_id : null,
      slot_label: active && last!.slot_id ? labels.get(last!.slot_id) ?? null : null,
      account_id: last?.account_id ?? null,
      start_date: current?.start_date ?? last?.start_date ?? null,
      end_date: last?.end_date ?? null,
      status: active ? "aktif" : a?.pending ? "menunggu_pembayaran" : last ? "berakhir" : "belum_ada",
      ends_today: active && last!.end_date === today,
      total_spent: a?.s ?? 0,
      trx_count: a?.n ?? 0,
    };
  });
}

export async function expiringToday(db: DB, today: string) {
  return (await getSlotsOverview(db, today)).filter((s) => s.status === "akan_berakhir");
}

/** Akhiri langganan lebih awal (mis. pelanggan berhenti): tanggal berakhir diubah ke hari ini sehingga slot bisa dipakai. */
export async function endSubscriptionNow(db: DB, transactionId: string, today: string) {
  await db.tx(async (db) => {
    const trx = await getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.payment_status !== "lunas" || trx.subscription_status === "dibatalkan")
      throw new BusinessError("Hanya langganan lunas yang bisa diakhiri.");
    if (trx.end_date! <= today) throw new BusinessError("Langganan ini sudah berakhir.");
    if (trx.start_date! > today)
      throw new BusinessError("Periode ini belum dimulai. Gunakan Batalkan untuk perpanjangan yang belum berjalan.");
    const later = await db.get<{ transaction_id: string }>(
      `SELECT transaction_id FROM transactions WHERE customer_id=? AND payment_status='lunas'
         AND subscription_status!='dibatalkan' AND start_date > ? LIMIT 1`,
      trx.customer_id,
      trx.start_date,
    );
    if (later) throw new BusinessError(`Batalkan dulu perpanjangan berikutnya (${later.transaction_id}).`);
    await db.run("UPDATE transactions SET end_date=?, updated_at=? WHERE transaction_id=?", today, nowJakarta(), transactionId);
    await db.run("UPDATE subscription_history SET new_end_date=? WHERE transaction_id=?", today, transactionId);
    await logAudit(db, "transaction", transactionId, "end", `Langganan diakhiri lebih awal (semula s/d ${trx.end_date})`, trx);
    await syncStatuses(db, today);
  });
}

/** Semua slot termasuk yang nonaktif (untuk label riwayat). */
export async function listSlotsAll(db: DB): Promise<(SlotInfo & { is_active: number })[]> {
  const rows = await db.all<Omit<SlotInfo, "label"> & { is_active: number }>(
    `SELECT s.slot_id, s.account_id, COALESCE(a.account_name, '-') account_name, s.slot_no, s.slot_name, s.is_active FROM slots s
     LEFT JOIN accounts a ON a.account_id = s.account_id ORDER BY s.account_id, s.slot_no`,
  );
  return rows.map((r) => ({ ...r, label: `${r.account_name} · ${r.slot_name}` }));
}

// ---------------------------------------------------------------- kelola akun

function cleanAccount(name: string, capacity: number) {
  const n = name.trim();
  if (!n) throw new BusinessError("Nama akun wajib diisi.");
  if (n.length > 60) throw new BusinessError("Nama akun terlalu panjang.");
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) throw new BusinessError("Jumlah slot harus 1–50.");
  return n;
}

/** Tambah akun Claude baru beserta slotnya (mis. "Akun 5 User", 5 slot). */
export async function createAccount(db: DB, name: string, capacity: number, notes?: string | null) {
  return db.tx(async (db) => {
    const n = cleanAccount(name, capacity);
    if (await db.get("SELECT 1 FROM accounts WHERE lower(account_name)=lower(?)", n)) throw new BusinessError(`Akun "${n}" sudah ada.`);
    const r = await db.run("INSERT INTO accounts (account_name, capacity, notes, created_at) VALUES (?, ?, ?, ?)", n, capacity, notes?.trim() || null, nowJakarta());
    const id = r.lastInsertRowid;
    for (let i = 1; i <= capacity; i++) await db.run("INSERT INTO slots (account_id, slot_no, slot_name) VALUES (?, ?, ?)", id, i, `Slot ${i}`);
    await logAudit(db, "account", id, "create", `Akun baru ${n} (${capacity} slot)`);
    return id;
  });
}

/**
 * Ubah nama / jumlah slot akun. Menambah slot membuat slot baru (atau mengaktifkan lagi slot lama);
 * mengurangi hanya boleh untuk slot yang sedang kosong dan tidak punya periode terjadwal.
 */
export async function updateAccount(db: DB, accountId: number, name: string, capacity: number, today: string, notes?: string | null) {
  await db.tx(async (db) => {
    const acc = await db.get<Account>("SELECT * FROM accounts WHERE account_id=?", accountId);
    if (!acc) throw new BusinessError("Akun tidak ditemukan.");
    const n = cleanAccount(name, capacity);
    if (await db.get("SELECT 1 FROM accounts WHERE lower(account_name)=lower(?) AND account_id != ?", n, accountId))
      throw new BusinessError(`Akun "${n}" sudah ada.`);

    const slots = await db.all<{ slot_id: number; slot_no: number; is_active: number }>(
      "SELECT slot_id, slot_no, is_active FROM slots WHERE account_id=? ORDER BY slot_no",
      accountId,
    );
    const active = slots.filter((x) => x.is_active);
    if (capacity > active.length) {
      let need = capacity - active.length;
      for (const x of slots.filter((x) => !x.is_active)) {
        if (!need) break;
        await db.run("UPDATE slots SET is_active=1 WHERE slot_id=?", x.slot_id);
        need--;
      }
      let no = slots.reduce((m, x) => Math.max(m, x.slot_no), 0);
      while (need-- > 0) {
        no++;
        await db.run("INSERT INTO slots (account_id, slot_no, slot_name) VALUES (?, ?, ?)", accountId, no, `Slot ${no}`);
      }
    } else if (capacity < active.length) {
      // Nonaktifkan slot kosong dengan nomor terbesar lebih dulu.
      let remove = active.length - capacity;
      for (const x of [...active].reverse()) {
        if (!remove) break;
        const busy = await db.get(
          `SELECT 1 FROM transactions WHERE slot_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan' AND end_date > ?`,
          x.slot_id,
          today,
        );
        if (busy) continue;
        await db.run("UPDATE slots SET is_active=0 WHERE slot_id=?", x.slot_id);
        remove--;
      }
      if (remove > 0)
        throw new BusinessError(`Tidak bisa mengurangi ${remove} slot lagi karena masih dipakai pelanggan aktif. Akhiri dulu langganannya.`);
    }
    await db.run("UPDATE accounts SET account_name=?, capacity=?, notes=? WHERE account_id=?", n, capacity, notes?.trim() || null, accountId);
    if (n !== acc.account_name) await db.run("UPDATE hpp SET account_name=? WHERE account_id=?", n, accountId);
    await logAudit(db, "account", accountId, "edit", `Akun ${acc.account_name} → ${n}, ${active.length} → ${capacity} slot`, acc);
    await syncStatuses(db, today);
  });
}

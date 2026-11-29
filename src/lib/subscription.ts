import type { DB } from "@/db";
import { addDays, addMonths, diffDays, isValidDate, nowJakarta } from "./time";

export const TOTAL_SLOTS = 3;

export class BusinessError extends Error {}

export type PaymentStatus = "lunas" | "belum_lunas";
export type SubStatus = "menunggu_pembayaran" | "aktif" | "berakhir" | "dibatalkan";
export type EffectiveStatus = SubStatus | "terjadwal";

export interface Transaction {
  transaction_id: string;
  customer_id: number;
  slot_id: number | null;
  package_id: number | null;
  package_name: string;
  duration_months: number;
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
  phone_number: string | null;
  notes: string | null;
  created_at: string;
}

// ---------------------------------------------------------------- periode

/**
 * Periode aktif: mulai `start`, berakhir sehari sebelum start + n bulan (inklusif).
 * Jika tanggal target tidak ada (mis. 31 Okt + 1 bulan), berakhir di hari terakhir bulan itu (30 Nov).
 */
export function computePeriod(start: string, months: number) {
  const target = addMonths(start, months);
  const clamped = target.slice(8) !== start.slice(8);
  return { start, end: clamped ? target : addDays(target, -1) };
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

export function logAudit(
  db: DB,
  entity: string,
  entityId: string | number,
  action: string,
  summary: string,
  before?: unknown,
  after?: unknown,
) {
  db.prepare(
    `INSERT INTO audit_logs (entity, entity_id, action, summary, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    entity,
    String(entityId),
    action,
    summary,
    before === undefined ? null : JSON.stringify(before),
    after === undefined ? null : JSON.stringify(after),
    nowJakarta(),
  );
}

function nextTransactionId(db: DB, purchaseDate: string) {
  const prefix = `TRX-${purchaseDate.replace(/-/g, "")}-`;
  const row = db
    .prepare("SELECT transaction_id FROM transactions WHERE transaction_id LIKE ? ORDER BY transaction_id DESC LIMIT 1")
    .get(prefix + "%") as { transaction_id: string } | undefined;
  const n = row ? Number(row.transaction_id.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(4, "0");
}

export function getTransaction(db: DB, id: string) {
  return db.prepare("SELECT * FROM transactions WHERE transaction_id = ?").get(id) as Transaction | undefined;
}

/** Tandai transaksi lunas yang masa berlakunya sudah lewat sebagai "berakhir" & sinkronkan status slot. */
export function syncStatuses(db: DB, today: string) {
  db.prepare(
    "UPDATE transactions SET subscription_status='berakhir' WHERE subscription_status='aktif' AND end_date < ?",
  ).run(today);
  db.prepare(
    "UPDATE transactions SET subscription_status='aktif' WHERE subscription_status='berakhir' AND payment_status='lunas' AND end_date >= ?",
  ).run(today);
  const upd = db.prepare("UPDATE slots SET status=? WHERE slot_id=?");
  for (const s of getSlotsOverview(db, today)) upd.run(s.status, s.slot_id);
}

// ---------------------------------------------------------------- slot

/** Transaksi lunas & tidak dibatalkan yang masih berlaku (end_date >= today), termasuk perpanjangan terjadwal. */
function liveTransactionsInSlot(db: DB, slotId: number, today: string) {
  return db
    .prepare(
      `SELECT t.*, c.customer_name, c.phone_number FROM transactions t
       JOIN customers c ON c.customer_id = t.customer_id
       WHERE t.slot_id = ? AND t.payment_status='lunas' AND t.subscription_status != 'dibatalkan'
         AND t.end_date >= ?
       ORDER BY t.start_date ASC`,
    )
    .all(slotId, today) as (Transaction & { customer_name: string; phone_number: string | null })[];
}

export type SlotStatus = "tersedia" | "terisi" | "akan_berakhir";

export interface SlotOverview {
  slot_id: number;
  slot_name: string;
  status: SlotStatus;
  customer_id: number | null;
  customer_name: string | null;
  phone_number: string | null;
  current_start: string | null;
  current_end: string | null;
  final_end: string | null; // termasuk perpanjangan terjadwal
  days_left: number | null;
  transaction_id: string | null;
}

export function getSlotsOverview(db: DB, today: string): SlotOverview[] {
  const slots = db.prepare("SELECT * FROM slots ORDER BY slot_id").all() as {
    slot_id: number;
    slot_name: string;
  }[];
  return slots.map((s) => {
    const live = liveTransactionsInSlot(db, s.slot_id, today);
    if (live.length === 0) {
      return {
        slot_id: s.slot_id,
        slot_name: s.slot_name,
        status: "tersedia",
        customer_id: null,
        customer_name: null,
        phone_number: null,
        current_start: null,
        current_end: null,
        final_end: null,
        days_left: null,
        transaction_id: null,
      };
    }
    const current = live.find((t) => t.start_date! <= today) ?? live[0];
    const finalEnd = live.reduce((m, t) => (t.end_date! > m ? t.end_date! : m), live[0].end_date!);
    return {
      slot_id: s.slot_id,
      slot_name: s.slot_name,
      status: finalEnd === today ? "akan_berakhir" : "terisi",
      customer_id: current.customer_id,
      customer_name: current.customer_name,
      phone_number: current.phone_number,
      current_start: current.start_date,
      current_end: current.end_date,
      final_end: finalEnd,
      days_left: diffDays(today, finalEnd),
      transaction_id: current.transaction_id,
    };
  });
}

/** Cek apakah slot dipakai pelanggan LAIN pada periode [start, end]. */
function slotConflict(db: DB, slotId: number, start: string, end: string, customerId: number) {
  return db
    .prepare(
      `SELECT t.transaction_id, c.customer_name FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
       WHERE t.slot_id = ? AND t.customer_id != ? AND t.payment_status='lunas'
         AND t.subscription_status != 'dibatalkan' AND t.start_date <= ? AND t.end_date >= ?
       LIMIT 1`,
    )
    .get(slotId, customerId, end, start) as { transaction_id: string; customer_name: string } | undefined;
}

/** Transaksi lunas terakhir pelanggan (berdasar tanggal akhir terjauh). */
export function latestPaidTransaction(db: DB, customerId: number, excludeId?: string) {
  return db
    .prepare(
      `SELECT * FROM transactions WHERE customer_id=? AND payment_status='lunas'
         AND subscription_status != 'dibatalkan' AND transaction_id != ?
       ORDER BY end_date DESC LIMIT 1`,
    )
    .get(customerId, excludeId ?? "") as Transaction | undefined;
}

export function availableSlotIds(db: DB, today: string): number[] {
  return getSlotsOverview(db, today)
    .filter((s) => s.status === "tersedia")
    .map((s) => s.slot_id);
}

// ---------------------------------------------------------------- pelanggan

export function createCustomer(db: DB, name: string, phone?: string | null, notes?: string | null) {
  const n = name.trim();
  if (!n) throw new BusinessError("Nama pelanggan wajib diisi.");
  const r = db
    .prepare("INSERT INTO customers (customer_name, phone_number, notes, created_at) VALUES (?, ?, ?, ?)")
    .run(n, phone?.trim() || null, notes?.trim() || null, nowJakarta());
  const id = Number(r.lastInsertRowid);
  logAudit(db, "customer", id, "create", `Pelanggan baru: ${n}`);
  return id;
}

export function updateCustomer(db: DB, id: number, data: { name: string; phone?: string | null; notes?: string | null }) {
  const before = db.prepare("SELECT * FROM customers WHERE customer_id=?").get(id) as Customer | undefined;
  if (!before) throw new BusinessError("Pelanggan tidak ditemukan.");
  if (!data.name.trim()) throw new BusinessError("Nama pelanggan wajib diisi.");
  db.prepare("UPDATE customers SET customer_name=?, phone_number=?, notes=? WHERE customer_id=?").run(
    data.name.trim(),
    data.phone?.trim() || null,
    data.notes?.trim() || null,
    id,
  );
  const after = db.prepare("SELECT * FROM customers WHERE customer_id=?").get(id);
  logAudit(db, "customer", id, "edit", `Ubah data pelanggan ${before.customer_name}`, before, after);
}

// ---------------------------------------------------------------- transaksi

export interface NewTransactionInput {
  customerId?: number | null;
  newCustomer?: { name: string; phone?: string | null } | null;
  packageId: number;
  price?: number | null;
  purchaseDate: string;
  purchaseTime: string;
  paid: boolean;
  slotId?: number | null;
  notes?: string | null;
}

export interface PayInput {
  paidDate: string;
  paidTime: string;
  slotId?: number | null;
}

/** Konfirmasi pembayaran: menetapkan slot dan masa berlaku. Dijalankan di dalam db.transaction oleh pemanggil. */
function applyPayment(db: DB, trx: Transaction, pay: PayInput, today: string) {
  if (trx.subscription_status === "dibatalkan") throw new BusinessError("Transaksi sudah dibatalkan.");
  if (trx.payment_status === "lunas") throw new BusinessError("Transaksi sudah lunas.");
  if (!isValidDate(pay.paidDate)) throw new BusinessError("Tanggal pembayaran tidak valid.");

  const prev = latestPaidTransaction(db, trx.customer_id, trx.transaction_id);
  let start: string;
  let slotId: number;
  let previousEnd: string | null = null;

  if (prev && prev.end_date! >= pay.paidDate) {
    // Masih aktif: masa baru disambung setelah tanggal akhir sebelumnya, slot tetap sama.
    start = addDays(prev.end_date!, 1);
    slotId = prev.slot_id!;
    previousEnd = prev.end_date;
  } else {
    // Baru / sudah berakhir: mulai dari tanggal pembayaran dikonfirmasi.
    start = pay.paidDate;
    previousEnd = prev?.end_date ?? null;
    const { end } = computePeriod(start, trx.duration_months);
    const free = (id: number) => !slotConflict(db, id, start, end, trx.customer_id);
    if (pay.slotId) {
      const c = slotConflict(db, pay.slotId, start, end, trx.customer_id);
      if (c) throw new BusinessError(`Slot ${pay.slotId} masih dipakai ${c.customer_name} pada periode tersebut.`);
      slotId = pay.slotId;
    } else if (prev?.slot_id && free(prev.slot_id)) {
      slotId = prev.slot_id;
    } else {
      const candidate = [1, 2, 3].find(free);
      if (!candidate) throw new BusinessError("Semua slot (3/3) masih terisi. Transaksi ditolak.");
      slotId = candidate;
    }
  }
  if (slotId < 1 || slotId > TOTAL_SLOTS) throw new BusinessError("Slot tidak valid.");

  const { end } = computePeriod(start, trx.duration_months);
  const conflict = slotConflict(db, slotId, start, end, trx.customer_id);
  if (conflict) throw new BusinessError(`Slot ${slotId} bentrok dengan ${conflict.customer_name}.`);

  const now = nowJakarta();
  db.prepare(
    `UPDATE transactions SET payment_status='lunas', subscription_status=?, paid_at=?, start_date=?, end_date=?,
       slot_id=?, updated_at=? WHERE transaction_id=?`,
  ).run(end < today ? "berakhir" : "aktif", `${pay.paidDate} ${pay.paidTime}`, start, end, slotId, now, trx.transaction_id);

  db.prepare(
    `INSERT INTO subscription_history (customer_id, transaction_id, slot_id, previous_end_date, new_start_date, new_end_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(trx.customer_id, trx.transaction_id, slotId, previousEnd, start, end, now);

  logAudit(db, "transaction", trx.transaction_id, "pay", `Pembayaran lunas, Slot ${slotId}, ${start} s/d ${end}`, trx, getTransaction(db, trx.transaction_id));
}

export function createTransaction(db: DB, input: NewTransactionInput, today: string): string {
  return db.transaction(() => {
    if (!isValidDate(input.purchaseDate)) throw new BusinessError("Tanggal pembelian tidak valid.");
    if (!/^\d{2}:\d{2}$/.test(input.purchaseTime)) throw new BusinessError("Jam transaksi tidak valid.");
    const pkg = db.prepare("SELECT * FROM packages WHERE id=?").get(input.packageId) as
      | { id: number; name: string; duration_months: number; price: number }
      | undefined;
    if (!pkg) throw new BusinessError("Paket tidak ditemukan.");
    const price = input.price ?? pkg.price;
    if (!Number.isFinite(price) || price < 0) throw new BusinessError("Harga tidak valid.");

    let customerId = input.customerId ?? null;
    if (customerId) {
      if (!db.prepare("SELECT 1 FROM customers WHERE customer_id=?").get(customerId))
        throw new BusinessError("Pelanggan tidak ditemukan.");
    }

    const prev = customerId ? latestPaidTransaction(db, customerId) : undefined;
    const holdsSlot = !!prev && prev.end_date! >= today;
    // Pelanggan yang tidak sedang menempati slot ditolak bila ketiga slot masih terisi.
    if (!holdsSlot && availableSlotIds(db, today).length === 0) {
      throw new BusinessError("Semua slot (3/3) masih terisi. Transaksi baru ditolak.");
    }

    if (!customerId) {
      if (!input.newCustomer?.name?.trim()) throw new BusinessError("Pilih pelanggan atau isi nama pelanggan baru.");
      customerId = createCustomer(db, input.newCustomer.name, input.newCustomer.phone);
    }

    const pending = db
      .prepare(
        "SELECT transaction_id FROM transactions WHERE customer_id=? AND payment_status='belum_lunas' AND subscription_status!='dibatalkan'",
      )
      .get(customerId) as { transaction_id: string } | undefined;
    if (pending) throw new BusinessError(`Pelanggan masih punya transaksi belum lunas (${pending.transaction_id}).`);

    const hasHistory = !!db
      .prepare("SELECT 1 FROM transactions WHERE customer_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan'")
      .get(customerId);

    const id = nextTransactionId(db, input.purchaseDate);
    const now = nowJakarta();
    db.prepare(
      `INSERT INTO transactions (transaction_id, customer_id, slot_id, package_id, package_name, duration_months, price, type,
         purchase_date, purchase_time, payment_status, subscription_status, notes, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'belum_lunas', 'menunggu_pembayaran', ?, ?, ?)`,
    ).run(
      id,
      customerId,
      pkg.id,
      pkg.name,
      pkg.duration_months,
      Math.round(price),
      hasHistory ? "perpanjangan" : "baru",
      input.purchaseDate,
      input.purchaseTime,
      input.notes?.trim() || null,
      now,
      now,
    );
    logAudit(db, "transaction", id, "create", `Transaksi ${hasHistory ? "perpanjangan" : "baru"} ${pkg.name}`);

    if (input.paid) {
      applyPayment(db, getTransaction(db, id)!, { paidDate: input.purchaseDate, paidTime: input.purchaseTime, slotId: input.slotId }, today);
    }
    syncStatuses(db, today);
    return id;
  })();
}

export function confirmPayment(db: DB, transactionId: string, pay: PayInput, today: string) {
  db.transaction(() => {
    const trx = getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    applyPayment(db, trx, pay, today);
    syncStatuses(db, today);
  })();
}

export function cancelTransaction(db: DB, transactionId: string, reason: string, today: string) {
  db.transaction(() => {
    const trx = getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.subscription_status === "dibatalkan") throw new BusinessError("Transaksi sudah dibatalkan.");
    if (!reason.trim()) throw new BusinessError("Alasan pembatalan wajib diisi.");
    if (trx.payment_status === "lunas") {
      const later = db
        .prepare(
          `SELECT transaction_id FROM transactions WHERE customer_id=? AND payment_status='lunas'
             AND subscription_status!='dibatalkan' AND start_date > ? LIMIT 1`,
        )
        .get(trx.customer_id, trx.start_date) as { transaction_id: string } | undefined;
      if (later)
        throw new BusinessError(`Batalkan dulu perpanjangan setelahnya (${later.transaction_id}).`);
    }
    db.prepare(
      "UPDATE transactions SET subscription_status='dibatalkan', cancel_reason=?, updated_at=? WHERE transaction_id=?",
    ).run(reason.trim(), nowJakarta(), transactionId);
    logAudit(db, "transaction", transactionId, "cancel", `Dibatalkan: ${reason.trim()}`, trx, getTransaction(db, transactionId));
    syncStatuses(db, today);
  })();
}

export function deleteTransaction(db: DB, transactionId: string, today: string) {
  db.transaction(() => {
    const trx = getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.payment_status === "lunas")
      throw new BusinessError("Transaksi lunas tidak boleh dihapus. Gunakan pembatalan agar riwayat tetap tersimpan.");
    db.prepare("DELETE FROM transactions WHERE transaction_id=?").run(transactionId);
    logAudit(db, "transaction", transactionId, "delete", "Transaksi belum lunas dihapus", trx);
    syncStatuses(db, today);
  })();
}

export interface EditTransactionInput {
  price: number;
  purchaseDate: string;
  purchaseTime: string;
  notes?: string | null;
  endDate?: string | null; // hanya untuk transaksi lunas
}

export function editTransaction(db: DB, transactionId: string, input: EditTransactionInput, today: string) {
  db.transaction(() => {
    const trx = getTransaction(db, transactionId);
    if (!trx) throw new BusinessError("Transaksi tidak ditemukan.");
    if (trx.subscription_status === "dibatalkan") throw new BusinessError("Transaksi dibatalkan tidak dapat diubah.");
    if (!Number.isFinite(input.price) || input.price < 0) throw new BusinessError("Harga tidak valid.");
    if (!isValidDate(input.purchaseDate)) throw new BusinessError("Tanggal pembelian tidak valid.");
    if (!/^\d{2}:\d{2}$/.test(input.purchaseTime)) throw new BusinessError("Jam tidak valid.");

    let endDate = trx.end_date;
    if (trx.payment_status === "lunas" && input.endDate && input.endDate !== trx.end_date) {
      if (!isValidDate(input.endDate)) throw new BusinessError("Tanggal berakhir tidak valid.");
      if (input.endDate < trx.start_date!) throw new BusinessError("Tanggal berakhir tidak boleh sebelum tanggal mulai.");
      const next = db
        .prepare(
          `SELECT start_date FROM transactions WHERE customer_id=? AND payment_status='lunas'
             AND subscription_status!='dibatalkan' AND start_date > ? ORDER BY start_date LIMIT 1`,
        )
        .get(trx.customer_id, trx.start_date) as { start_date: string } | undefined;
      if (next && input.endDate >= next.start_date)
        throw new BusinessError("Tanggal berakhir bertabrakan dengan periode perpanjangan berikutnya.");
      const c = slotConflict(db, trx.slot_id!, trx.start_date!, input.endDate, trx.customer_id);
      if (c) throw new BusinessError(`Slot ${trx.slot_id} bentrok dengan ${c.customer_name}.`);
      endDate = input.endDate;
    }

    db.prepare(
      `UPDATE transactions SET price=?, purchase_date=?, purchase_time=?, notes=?, end_date=?, updated_at=? WHERE transaction_id=?`,
    ).run(Math.round(input.price), input.purchaseDate, input.purchaseTime, input.notes?.trim() || null, endDate, nowJakarta(), transactionId);
    if (endDate !== trx.end_date) {
      db.prepare("UPDATE subscription_history SET new_end_date=? WHERE transaction_id=?").run(endDate, transactionId);
    }
    logAudit(db, "transaction", transactionId, "edit", "Ubah data transaksi", trx, getTransaction(db, transactionId));
    syncStatuses(db, today);
  })();
}

// ---------------------------------------------------------------- query bantu

export interface CustomerSummary extends Customer {
  slot_id: number | null;
  start_date: string | null;
  end_date: string | null;
  status: "aktif" | "berakhir" | "menunggu_pembayaran" | "belum_ada";
  ends_today: boolean;
  total_spent: number;
  trx_count: number;
}

export function listCustomers(db: DB, today: string): CustomerSummary[] {
  const customers = db.prepare("SELECT * FROM customers ORDER BY customer_name COLLATE NOCASE").all() as Customer[];
  return customers.map((c) => {
    const last = latestPaidTransaction(db, c.customer_id);
    const current = db
      .prepare(
        `SELECT * FROM transactions WHERE customer_id=? AND payment_status='lunas' AND subscription_status!='dibatalkan'
           AND start_date <= ? AND end_date >= ? ORDER BY start_date DESC LIMIT 1`,
      )
      .get(c.customer_id, today, today) as Transaction | undefined;
    const pending = db
      .prepare("SELECT 1 FROM transactions WHERE customer_id=? AND payment_status='belum_lunas' AND subscription_status!='dibatalkan'")
      .get(c.customer_id);
    const agg = db
      .prepare(
        `SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN payment_status='lunas' AND subscription_status!='dibatalkan' THEN price END),0) s
         FROM transactions WHERE customer_id=?`,
      )
      .get(c.customer_id) as { n: number; s: number };
    const active = !!last && last.end_date! >= today;
    return {
      ...c,
      slot_id: active ? last!.slot_id : null,
      start_date: current?.start_date ?? last?.start_date ?? null,
      end_date: last?.end_date ?? null,
      status: active ? "aktif" : pending ? "menunggu_pembayaran" : last ? "berakhir" : "belum_ada",
      ends_today: active && last!.end_date === today,
      total_spent: agg.s,
      trx_count: agg.n,
    };
  });
}

export function expiringToday(db: DB, today: string) {
  return getSlotsOverview(db, today).filter((s) => s.status === "akan_berakhir");
}

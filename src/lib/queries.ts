import type { DB } from "@/db";
import type { TrxRow } from "@/components/transactions";
import { getSlotsOverview, listAccounts, type SlotOverview } from "@/lib/subscription";

export type SlotOpt = { slot_id: number; label: string; account_id: number; free: boolean };

/** Pilihan slot (dengan label akun) + daftar akun, untuk form. Berikan `overview` bila sudah dihitung agar tidak query ulang. */
export async function slotOptions(db: DB, today: string, overview?: SlotOverview[]) {
  const ov = overview ?? (await getSlotsOverview(db, today));
  const slots: SlotOpt[] = ov.map((s) => ({ slot_id: s.slot_id, label: s.label, account_id: s.account_id, free: s.status !== "terisi" }));
  const accounts = (await listAccounts(db)).map((a) => ({
    ...a,
    free: slots.filter((s) => s.account_id === a.account_id && s.free).length,
    total: slots.filter((s) => s.account_id === a.account_id).length,
  }));
  return { slots, free: slots.filter((s) => s.free), accounts };
}

export interface TrxFilter {
  q?: string;
  from?: string;
  to?: string;
  package?: string;
  status?: string; // lunas | belum_lunas | aktif | berakhir | dibatalkan
  slot?: string;
  account?: string;
  customerId?: number;
  limit?: number;
}

export async function listTransactions(db: DB, f: TrxFilter, today: string): Promise<TrxRow[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.q) {
    where.push("(c.customer_name LIKE ? OR t.transaction_id LIKE ?)");
    params.push(`%${f.q}%`, `%${f.q}%`);
  }
  if (f.from) {
    where.push("t.purchase_date >= ?");
    params.push(f.from);
  }
  if (f.to) {
    where.push("t.purchase_date <= ?");
    params.push(f.to);
  }
  if (f.package) {
    where.push("t.package_name = ?");
    params.push(f.package);
  }
  if (f.account) {
    where.push("t.account_id = ?");
    params.push(Number(f.account));
  }
  if (f.slot) {
    where.push("t.slot_id = ?");
    params.push(Number(f.slot));
  }
  if (f.customerId) {
    where.push("t.customer_id = ?");
    params.push(f.customerId);
  }
  switch (f.status) {
    case "lunas":
    case "belum_lunas":
      where.push("t.payment_status = ? AND t.subscription_status != 'dibatalkan'");
      params.push(f.status);
      break;
    case "aktif":
      where.push("t.payment_status='lunas' AND t.subscription_status!='dibatalkan' AND t.end_date >= ?");
      params.push(today);
      break;
    case "berakhir":
      where.push("t.payment_status='lunas' AND t.subscription_status!='dibatalkan' AND t.end_date < ?");
      params.push(today);
      break;
    case "dibatalkan":
      where.push("t.subscription_status='dibatalkan'");
      break;
  }
  const sql = `SELECT t.*, c.customer_name, a.account_name,
      CASE WHEN s.slot_id IS NULL THEN NULL ELSE COALESCE(a.account_name, '-') || ' · ' || s.slot_name END AS slot_label
    FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
    LEFT JOIN slots s ON s.slot_id = t.slot_id
    LEFT JOIN accounts a ON a.account_id = t.account_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY t.purchase_date DESC, t.purchase_time DESC, t.transaction_id DESC
    ${f.limit ? `LIMIT ${Math.floor(f.limit)}` : ""}`;
  return db.all<TrxRow>(sql, ...params);
}

export async function packageNames(db: DB): Promise<string[]> {
  return ((await db.all("SELECT DISTINCT package_name n FROM transactions UNION SELECT name FROM packages ORDER BY 1") as { n: string }[])).map(
    (r) => r.n,
  );
}

export async function activePackages(db: DB) {
  return await db.all("SELECT id, name, duration_months, duration_days, price FROM packages WHERE is_active=1 ORDER BY duration_months * 31 + duration_days") as {
    id: number;
    name: string;
    duration_months: number;
    duration_days: number;
    price: number;
  }[];
}

/** Jumlah transaksi belum lunas (tanpa mengambil barisnya). */
export async function countPending(db: DB): Promise<number> {
  return (await db.get<{ c: number }>("SELECT COUNT(*) c FROM transactions WHERE payment_status='belum_lunas' AND subscription_status!='dibatalkan'"))?.c ?? 0;
}

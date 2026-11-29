import type { DB } from "@/db";
import type { TrxRow } from "@/components/transactions";

export interface TrxFilter {
  q?: string;
  from?: string;
  to?: string;
  package?: string;
  status?: string; // lunas | belum_lunas | aktif | berakhir | dibatalkan
  slot?: string;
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
  const sql = `SELECT t.*, c.customer_name FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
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

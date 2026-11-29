import type { DB } from "@/db";

export interface FinanceSummary {
  from: string;
  to: string;
  total_transactions: number;
  total_customers: number;
  income: number;
  hpp: number;
  opex: number;
  profit: number;
}

/**
 * Ringkasan keuangan periode [from, to] (inklusif).
 * - Dana masuk: transaksi lunas & tidak dibatalkan berdasar tanggal pembayaran (paid_at).
 * - HPP: berdasar tanggal pembayaran biaya akun (tidak terkait jumlah transaksi/perpanjangan).
 * - Biaya operasional: berdasar tanggal biaya.
 */
export function financeSummary(db: DB, from: string, to: string): FinanceSummary {
  const inc = db
    .prepare(
      `SELECT COUNT(*) n, COUNT(DISTINCT customer_id) c, COALESCE(SUM(price),0) s FROM transactions
       WHERE payment_status='lunas' AND subscription_status!='dibatalkan'
         AND substr(paid_at,1,10) BETWEEN ? AND ?`,
    )
    .get(from, to) as { n: number; c: number; s: number };
  const hpp = (
    db.prepare("SELECT COALESCE(SUM(amount),0) s FROM hpp WHERE payment_date BETWEEN ? AND ?").get(from, to) as { s: number }
  ).s;
  const opex = (
    db
      .prepare("SELECT COALESCE(SUM(amount),0) s FROM operational_expenses WHERE expense_date BETWEEN ? AND ?")
      .get(from, to) as { s: number }
  ).s;
  return {
    from,
    to,
    total_transactions: inc.n,
    total_customers: inc.c,
    income: inc.s,
    hpp,
    opex,
    profit: inc.s - hpp - opex,
  };
}

export function totalIncomeAllTime(db: DB): number {
  return (
    db
      .prepare(
        "SELECT COALESCE(SUM(price),0) s FROM transactions WHERE payment_status='lunas' AND subscription_status!='dibatalkan'",
      )
      .get() as { s: number }
  ).s;
}

export interface ReportRow {
  date: string;
  kind: "Pemasukan" | "HPP" | "Biaya Operasional";
  reference: string;
  description: string;
  amount: number;
}

/** Rincian semua arus kas pada periode, urut tanggal. Pemasukan bernilai positif, biaya negatif. */
export function reportDetail(db: DB, from: string, to: string): ReportRow[] {
  const income = db
    .prepare(
      `SELECT substr(t.paid_at,1,10) date, t.transaction_id ref, c.customer_name name, t.package_name pkg, t.type, t.slot_id, t.price
       FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
       WHERE t.payment_status='lunas' AND t.subscription_status!='dibatalkan'
         AND substr(t.paid_at,1,10) BETWEEN ? AND ?`,
    )
    .all(from, to) as { date: string; ref: string; name: string; pkg: string; type: string; slot_id: number; price: number }[];
  const hpp = db
    .prepare("SELECT payment_date date, hpp_id, account_name, period, amount, description FROM hpp WHERE payment_date BETWEEN ? AND ?")
    .all(from, to) as { date: string; hpp_id: number; account_name: string; period: string; amount: number; description: string | null }[];
  const opex = db
    .prepare(
      "SELECT expense_date date, expense_id, category, amount, description FROM operational_expenses WHERE expense_date BETWEEN ? AND ?",
    )
    .all(from, to) as { date: string; expense_id: number; category: string; amount: number; description: string | null }[];

  const rows: ReportRow[] = [
    ...income.map((r) => ({
      date: r.date,
      kind: "Pemasukan" as const,
      reference: r.ref,
      description: `${r.name} – ${r.pkg} (${r.type}, Slot ${r.slot_id})`,
      amount: r.price,
    })),
    ...hpp.map((r) => ({
      date: r.date,
      kind: "HPP" as const,
      reference: `HPP-${r.hpp_id}`,
      description: `${r.account_name} periode ${r.period}${r.description ? ` – ${r.description}` : ""}`,
      amount: -r.amount,
    })),
    ...opex.map((r) => ({
      date: r.date,
      kind: "Biaya Operasional" as const,
      reference: `OPS-${r.expense_id}`,
      description: `${r.category}${r.description ? ` – ${r.description}` : ""}`,
      amount: -r.amount,
    })),
  ];
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));
}

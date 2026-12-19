import type { DB } from "@/db";
import { addDays } from "./time";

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

type Arg = string | number | null;

/** Filter akun: null/undefined = semua akun (gabungan). */
function accFilter(col: string, accountId?: number | null): { sql: string; args: Arg[] } {
  return accountId ? { sql: ` AND ${col} = ?`, args: [accountId] } : { sql: "", args: [] };
}

/**
 * Ringkasan keuangan periode [from, to] (inklusif), bisa per akun atau gabungan.
 * - Dana masuk: transaksi lunas & tidak dibatalkan berdasar tanggal pembayaran (paid_at).
 * - HPP: berdasar tanggal pembayaran biaya akun (tidak terkait jumlah transaksi/perpanjangan).
 * - Biaya operasional: berdasar tanggal biaya. Saat difilter per akun, hanya biaya yang ditandai untuk akun itu
 *   (biaya "Umum" hanya masuk laporan gabungan).
 */
/**
 * paid_at berisi "YYYY-MM-DD HH:mm". Rentang tanggal [from, to] ditulis sebagai paid_at >= from AND paid_at < to+1 hari,
 * hasilnya sama dengan substr(paid_at,1,10) BETWEEN from AND to, tetapi bisa memakai index paid_at.
 */
function paidRange(col: string, from: string, to: string) {
  return { sql: `${col} >= ? AND ${col} < ?`, args: [from, addDays(to, 1)] };
}

export async function financeSummary(db: DB, from: string, to: string, accountId?: number | null): Promise<FinanceSummary> {
  const t = accFilter("account_id", accountId);
  const paid = paidRange("paid_at", from, to);
  const [inc, hppRow, opexRow] = await Promise.all([
    db.get<{ n: number; c: number; s: number }>(
      `SELECT COUNT(*) n, COUNT(DISTINCT customer_id) c, COALESCE(SUM(price),0) s FROM transactions
       WHERE payment_status='lunas' AND subscription_status!='dibatalkan'
         AND ${paid.sql}${t.sql}`,
      ...paid.args, ...t.args,
    ),
    db.get<{ s: number }>(`SELECT COALESCE(SUM(amount),0) s FROM hpp WHERE payment_date BETWEEN ? AND ?${t.sql}`, from, to, ...t.args),
    db.get<{ s: number }>(
      `SELECT COALESCE(SUM(amount),0) s FROM operational_expenses WHERE expense_date BETWEEN ? AND ?${t.sql}`,
      from, to, ...t.args,
    ),
  ]);
  const hpp = hppRow!.s;
  const opex = opexRow!.s;
  return {
    from,
    to,
    total_transactions: inc!.n,
    total_customers: inc!.c,
    income: inc!.s,
    hpp,
    opex,
    profit: inc!.s - hpp - opex,
  };
}

/** Ringkasan per akun + baris "Umum / tanpa akun" bila ada, untuk tabel perbandingan. */
export async function financeByAccount(db: DB, from: string, to: string) {
  const paid = paidRange("paid_at", from, to);
  // Satu query per jenis (dikelompokkan per akun), bukan satu ringkasan per akun. Semua berjalan paralel.
  const [accounts, incomeBy, hppBy, opexBy, all] = await Promise.all([
    db.all<{ account_id: number; account_name: string; capacity: number }>("SELECT account_id, account_name, capacity FROM accounts ORDER BY account_id"),
    db.all<{ account_id: number | null; n: number; c: number; s: number }>(
      `SELECT account_id, COUNT(*) n, COUNT(DISTINCT customer_id) c, COALESCE(SUM(price),0) s FROM transactions
       WHERE payment_status='lunas' AND subscription_status!='dibatalkan' AND ${paid.sql} GROUP BY account_id`,
      ...paid.args,
    ),
    db.all<{ account_id: number | null; s: number }>(
      "SELECT account_id, COALESCE(SUM(amount),0) s FROM hpp WHERE payment_date BETWEEN ? AND ? GROUP BY account_id", from, to,
    ),
    db.all<{ account_id: number | null; s: number }>(
      "SELECT account_id, COALESCE(SUM(amount),0) s FROM operational_expenses WHERE expense_date BETWEEN ? AND ? GROUP BY account_id", from, to,
    ),
    financeSummary(db, from, to),
  ]);
  const inc = new Map(incomeBy.map((r) => [r.account_id, r]));
  const hppMap = new Map(hppBy.map((r) => [r.account_id, r.s]));
  const opexMap = new Map(opexBy.map((r) => [r.account_id, r.s]));
  const rows: (FinanceSummary & { account_id: number | null; account_name: string })[] = accounts.map((a) => {
    const i = inc.get(a.account_id);
    const income = i?.s ?? 0;
    const hpp = hppMap.get(a.account_id) ?? 0;
    const opex = opexMap.get(a.account_id) ?? 0;
    return {
      account_id: a.account_id,
      account_name: a.account_name,
      from,
      to,
      total_transactions: i?.n ?? 0,
      total_customers: i?.c ?? 0,
      income,
      hpp,
      opex,
      profit: income - hpp - opex,
    };
  });
  const sum = (k: "income" | "hpp" | "opex" | "total_transactions") => rows.reduce((x, r) => x + r[k], 0);
  const rest = {
    income: all.income - sum("income"),
    hpp: all.hpp - sum("hpp"),
    opex: all.opex - sum("opex"),
    total_transactions: all.total_transactions - sum("total_transactions"),
  };
  if (rest.income || rest.hpp || rest.opex || rest.total_transactions)
    rows.push({
      account_id: null,
      account_name: "Umum / tanpa akun",
      from,
      to,
      total_customers: 0,
      ...rest,
      profit: rest.income - rest.hpp - rest.opex,
    });
  return { rows, all };
}

export async function totalIncomeAllTime(db: DB, accountId?: number | null): Promise<number> {
  const t = accFilter("account_id", accountId);
  return (await db.get<{ s: number }>(
    `SELECT COALESCE(SUM(price),0) s FROM transactions WHERE payment_status='lunas' AND subscription_status!='dibatalkan'${t.sql}`,
    ...t.args,
  ))!.s;
}

export interface ReportRow {
  date: string;
  kind: "Pemasukan" | "HPP" | "Biaya Operasional";
  account: string;
  reference: string;
  description: string;
  amount: number;
}

/** Rincian semua arus kas pada periode, urut tanggal. Pemasukan bernilai positif, biaya negatif. */
export async function reportDetail(db: DB, from: string, to: string, accountId?: number | null): Promise<ReportRow[]> {
  const tt = accFilter("t.account_id", accountId);
  const ht = accFilter("h.account_id", accountId);
  const ot = accFilter("o.account_id", accountId);
  const paid = paidRange("t.paid_at", from, to);
  const [income, hpp, opex] = await Promise.all([db.all<{
    date: string; ref: string; name: string; pkg: string; type: string; slot_name: string | null; acc: string | null; price: number;
  }>(
    `SELECT substr(t.paid_at,1,10) date, t.transaction_id ref, c.customer_name name, t.package_name pkg, t.type,
            s.slot_name, a.account_name acc, t.price
     FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
     LEFT JOIN slots s ON s.slot_id=t.slot_id LEFT JOIN accounts a ON a.account_id=t.account_id
     WHERE t.payment_status='lunas' AND t.subscription_status!='dibatalkan'
       AND ${paid.sql}${tt.sql}`,
    ...paid.args, ...tt.args,
  ),
  db.all<{ date: string; hpp_id: number; account_name: string; period: string; amount: number; description: string | null }>(
    `SELECT h.payment_date date, h.hpp_id, h.account_name, h.period, h.amount, h.description FROM hpp h
     WHERE h.payment_date BETWEEN ? AND ?${ht.sql}`,
    from, to, ...ht.args,
  ),
  db.all<{ date: string; expense_id: number; category: string; amount: number; description: string | null; acc: string | null }>(
    `SELECT o.expense_date date, o.expense_id, o.category, o.amount, o.description, a.account_name acc
     FROM operational_expenses o LEFT JOIN accounts a ON a.account_id=o.account_id
     WHERE o.expense_date BETWEEN ? AND ?${ot.sql}`,
    from, to, ...ot.args,
  )]);

  const rows: ReportRow[] = [
    ...income.map((r) => ({
      date: r.date,
      kind: "Pemasukan" as const,
      account: r.acc ?? "-",
      reference: r.ref,
      description: `${r.name} – ${r.pkg} (${r.type}${r.slot_name ? `, ${r.slot_name}` : ""})`,
      amount: r.price,
    })),
    ...hpp.map((r) => ({
      date: r.date,
      kind: "HPP" as const,
      account: r.account_name,
      reference: `HPP-${r.hpp_id}`,
      description: `Biaya akun periode ${r.period}${r.description ? ` – ${r.description}` : ""}`,
      amount: -r.amount,
    })),
    ...opex.map((r) => ({
      date: r.date,
      kind: "Biaya Operasional" as const,
      account: r.acc ?? "Umum",
      reference: `OPS-${r.expense_id}`,
      description: `${r.category}${r.description ? ` – ${r.description}` : ""}`,
      amount: -r.amount,
    })),
  ];
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference));
}

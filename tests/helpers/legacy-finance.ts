// Salinan PERSIS versi sebelum optimasi (commit 3bc175f), hanya untuk membandingkan hasil di test.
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
export async function financeSummary(db: DB, from: string, to: string, accountId?: number | null): Promise<FinanceSummary> {
  const t = accFilter("account_id", accountId);
  const inc = (await db.get<{ n: number; c: number; s: number }>(
    `SELECT COUNT(*) n, COUNT(DISTINCT customer_id) c, COALESCE(SUM(price),0) s FROM transactions
     WHERE payment_status='lunas' AND subscription_status!='dibatalkan'
       AND substr(paid_at,1,10) BETWEEN ? AND ?${t.sql}`,
    from, to, ...t.args,
  ))!;
  const hpp = (await db.get<{ s: number }>(
    `SELECT COALESCE(SUM(amount),0) s FROM hpp WHERE payment_date BETWEEN ? AND ?${t.sql}`,
    from, to, ...t.args,
  ))!.s;
  const opex = (await db.get<{ s: number }>(
    `SELECT COALESCE(SUM(amount),0) s FROM operational_expenses WHERE expense_date BETWEEN ? AND ?${t.sql}`,
    from, to, ...t.args,
  ))!.s;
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

/** Ringkasan per akun + baris "Umum / tanpa akun" bila ada, untuk tabel perbandingan. */
export async function financeByAccount(db: DB, from: string, to: string) {
  const accounts = await db.all<{ account_id: number; account_name: string; capacity: number }>(
    "SELECT account_id, account_name, capacity FROM accounts ORDER BY account_id",
  );
  const rows: (FinanceSummary & { account_id: number | null; account_name: string })[] = [];
  for (const a of accounts) rows.push({ account_id: a.account_id, account_name: a.account_name, ...(await financeSummary(db, from, to, a.account_id)) });
  const all = await financeSummary(db, from, to);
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
  const income = await db.all<{
    date: string; ref: string; name: string; pkg: string; type: string; slot_name: string | null; acc: string | null; price: number;
  }>(
    `SELECT substr(t.paid_at,1,10) date, t.transaction_id ref, c.customer_name name, t.package_name pkg, t.type,
            s.slot_name, a.account_name acc, t.price
     FROM transactions t JOIN customers c ON c.customer_id=t.customer_id
     LEFT JOIN slots s ON s.slot_id=t.slot_id LEFT JOIN accounts a ON a.account_id=t.account_id
     WHERE t.payment_status='lunas' AND t.subscription_status!='dibatalkan'
       AND substr(t.paid_at,1,10) BETWEEN ? AND ?${tt.sql}`,
    from, to, ...tt.args,
  );
  const hpp = await db.all<{ date: string; hpp_id: number; account_name: string; period: string; amount: number; description: string | null }>(
    `SELECT h.payment_date date, h.hpp_id, h.account_name, h.period, h.amount, h.description FROM hpp h
     WHERE h.payment_date BETWEEN ? AND ?${ht.sql}`,
    from, to, ...ht.args,
  );
  const opex = await db.all<{ date: string; expense_id: number; category: string; amount: number; description: string | null; acc: string | null }>(
    `SELECT o.expense_date date, o.expense_id, o.category, o.amount, o.description, a.account_name acc
     FROM operational_expenses o LEFT JOIN accounts a ON a.account_id=o.account_id
     WHERE o.expense_date BETWEEN ? AND ?${ot.sql}`,
    from, to, ...ot.args,
  );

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

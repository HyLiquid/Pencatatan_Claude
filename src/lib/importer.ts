import type { DB } from "@/db";
import { BusinessError, createTransaction } from "./subscription";
import { isValidDate } from "./time";

/** Kolom template import (baris pertama file). */
export const IMPORT_HEADERS = ["nama", "no_hp", "paket", "harga", "tanggal_mulai", "tanggal_berakhir", "slot", "catatan"];

export const IMPORT_EXAMPLE = [
  ["Andi", "081234567890", "1 bulan", "200000", "2026-10-01", "", "1", "pelanggan lama"],
  ["Budi", "", "1 minggu", "70000", "15/11/2026", "", "", "diskon 10rb"],
  ["Citra", "", "3 hari", "45000", "20/11/2026", "23/11/2026", "3", ""],
];

/** Parser CSV sederhana (mendukung tanda kutip, pemisah koma atau titik koma). */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

/** Terima YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY. */
export function parseTanggal(v: string): string | null {
  v = v.trim();
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let out: string | null = null;
  if (m) out = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) out = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return out && isValidDate(out) ? out : null;
}

export function parseHarga(v: string): number | null {
  const d = v.replace(/rp/i, "").replace(/[.\s]/g, "").replace(/,00$/, "").replace(/,/g, "");
  return /^\d+$/.test(d) ? Number(d) : null;
}

type Pkg = { id: number; name: string; duration_months: number; duration_days: number; price: number };

/** Cocokkan teks paket: nama paket tersimpan, atau "N hari/minggu/bulan". */
function matchPackage(text: string, pkgs: Pkg[]): { durationValue: number; durationUnit: string } | null {
  const t = text.trim().toLowerCase();
  const byName = pkgs.find((p) => p.name.toLowerCase() === t);
  if (byName) {
    if (byName.duration_months > 0) return { durationValue: byName.duration_months, durationUnit: "bulan" };
    return { durationValue: byName.duration_days, durationUnit: "hari" };
  }
  const m = t.match(/^(\d+)\s*(hari|h|minggu|mg|bulan|bln)$/);
  if (!m) return null;
  const unit = m[2].startsWith("h") ? "hari" : m[2] === "bulan" || m[2] === "bln" ? "bulan" : "minggu";
  return { durationValue: Number(m[1]), durationUnit: unit };
}

export interface ImportResult {
  imported: number;
  errors: { line: number; message: string }[];
}

export async function importTransactions(db: DB, csv: string, today: string): Promise<ImportResult> {
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new BusinessError("File kosong atau hanya berisi judul kolom.");
  const header = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const col = (name: string) => header.indexOf(name);
  for (const req of ["nama", "paket", "harga", "tanggal_mulai"])
    if (col(req) < 0) throw new BusinessError(`Kolom "${req}" tidak ditemukan. Gunakan template yang disediakan.`);

  const pkgs = await db.all<Pkg>("SELECT id, name, duration_months, duration_days, price FROM packages");
  const errors: ImportResult["errors"] = [];
  const parsed: { line: number; data: Parameters<typeof createTransaction>[1]; name: string; phone: string }[] = [];

  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const get = (n: string) => (col(n) >= 0 ? r[col(n)] ?? "" : "");
    const name = get("nama");
    if (!name) return errors.push({ line, message: "Nama kosong." });
    const pkg = matchPackage(get("paket"), pkgs);
    if (!pkg) return errors.push({ line, message: `Paket "${get("paket")}" tidak dikenal.` });
    const price = parseHarga(get("harga"));
    if (price === null) return errors.push({ line, message: `Harga "${get("harga")}" tidak valid.` });
    const start = parseTanggal(get("tanggal_mulai"));
    if (!start) return errors.push({ line, message: `Tanggal mulai "${get("tanggal_mulai")}" tidak valid.` });
    const endRaw = get("tanggal_berakhir");
    const end = endRaw ? parseTanggal(endRaw) : null;
    if (endRaw && !end) return errors.push({ line, message: `Tanggal berakhir "${endRaw}" tidak valid.` });
    const slotRaw = get("slot");
    const slot = slotRaw ? Number(slotRaw.replace(/\D/g, "")) : null;
    if (slotRaw && (!slot || slot < 1 || slot > 3)) return errors.push({ line, message: `Slot "${slotRaw}" harus 1, 2, atau 3.` });
    parsed.push({
      line,
      name,
      phone: get("no_hp"),
      data: {
        durationValue: pkg.durationValue,
        durationUnit: pkg.durationUnit,
        price,
        purchaseDate: start,
        purchaseTime: "00:00",
        paid: true,
        slotId: slot,
        startDate: start,
        endDate: end,
        notes: [get("catatan"), "import"].filter(Boolean).join(" · "),
      },
    });
  });

  // Urutkan per tanggal mulai agar perpanjangan tercatat setelah pembelian sebelumnya.
  parsed.sort((a, b) => a.data.startDate!.localeCompare(b.data.startDate!) || a.line - b.line);
  let imported = 0;
  for (const p of parsed) {
    try {
      const existing = await db.get<{ customer_id: number }>(
        "SELECT customer_id FROM customers WHERE lower(customer_name)=lower(?) ORDER BY customer_id LIMIT 1",
        p.name,
      );
      await createTransaction(
        db,
        { ...p.data, customerId: existing?.customer_id ?? null, newCustomer: existing ? null : { name: p.name, phone: p.phone } },
        today,
      );
      imported++;
    } catch (e) {
      errors.push({ line: p.line, message: e instanceof Error ? e.message : String(e) });
    }
  }
  errors.sort((a, b) => a.line - b.line);
  return { imported, errors };
}

import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { financeSummary, reportDetail } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { listTransactions } from "@/lib/queries";
import { effectiveStatus } from "@/lib/subscription";
import { formatDurasi, todayJakarta } from "@/lib/time";

export const dynamic = "force-dynamic";

type Cell = string | number | null;

function toCsv(rows: Cell[][]) {
  const esc = (v: Cell) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

async function toXlsx(sheets: { name: string; rows: Cell[][]; moneyCols?: number[] }[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Claude Sharing Management System";
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name);
    s.rows.forEach((r) => ws.addRow(r));
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c, i) => {
      let w = 10;
      c.eachCell?.({ includeEmpty: false }, (cell) => (w = Math.max(w, String(cell.value ?? "").length + 2)));
      c.width = Math.min(w, 50);
      if (s.moneyCols?.includes(i)) c.numFmt = '"Rp"#,##0;[Red]-"Rp"#,##0';
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
  const db = await getDb();
  const today = todayJakarta();
  let filename: string;
  let sheets: { name: string; rows: Cell[][]; moneyCols?: number[] }[];

  if (type === "riwayat") {
    const rows = (await listTransactions(
      db,
      {
        q: sp.get("q") || undefined,
        from: sp.get("from") || undefined,
        to: sp.get("to") || undefined,
        package: sp.get("package") || undefined,
        status: sp.get("status") || undefined,
        slot: sp.get("slot") || undefined,
      },
      today,
    ));
    filename = `riwayat-pembelian-${today}`;
    sheets = [
      {
        name: "Riwayat",
        moneyCols: [5],
        rows: [
          ["No. Transaksi", "Pelanggan", "Jenis", "Paket", "Durasi", "Harga", "Tanggal Pembelian", "Jam", "Tanggal Bayar", "Mulai", "Berakhir", "Slot", "Status Pembayaran", "Status Langganan", "Catatan"],
          ...rows.map((t) => [
            t.transaction_id, t.customer_name, t.type, t.package_name, formatDurasi(t.duration_months, t.duration_days), t.price, t.purchase_date, t.purchase_time,
            t.paid_at, t.start_date, t.end_date, t.slot_id, t.payment_status === "lunas" ? "Lunas" : "Belum lunas",
            effectiveStatus(t, today), t.cancel_reason ? `Dibatalkan: ${t.cancel_reason}` : t.notes,
          ]),
        ],
      },
    ];
  } else if (type === "laporan") {
    const p = resolvePeriod(sp.get("periode") ?? "bulanan", sp.get("tanggal") || today, sp.get("from") ?? undefined, sp.get("to") ?? undefined);
    const s = (await financeSummary(db, p.from, p.to));
    const detail = (await reportDetail(db, p.from, p.to));
    filename = `laporan-${p.type}-${p.from}_${p.to}`;
    sheets = [
      {
        name: "Ringkasan",
        moneyCols: [1],
        rows: [
          ["Komponen", "Nilai"],
          ["Periode", `${p.label} (${p.from} s/d ${p.to})`],
          ["Total Transaksi", s.total_transactions],
          ["Total Pelanggan", s.total_customers],
          ["Total Dana Masuk", s.income],
          ["Total HPP", s.hpp],
          ["Biaya Operasional", s.opex],
          ["Profit/Loss", s.profit],
        ],
      },
      {
        name: "Rincian",
        moneyCols: [4],
        rows: [["Tanggal", "Jenis", "Referensi", "Keterangan", "Nominal"], ...detail.map((r) => [r.date, r.kind, r.reference, r.description, r.amount])],
      },
    ];
  } else {
    return NextResponse.json({ error: "Tipe ekspor tidak dikenal" }, { status: 404 });
  }

  if (format === "xlsx") {
    return new NextResponse(new Uint8Array(await toXlsx(sheets)), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      },
    });
  }
  const rows = sheets.length === 1 ? sheets[0].rows : sheets.flatMap((s, i) => [...(i ? [[]] : []), [`# ${s.name}`], ...s.rows]);
  return new NextResponse(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.csv"` },
  });
}

import { NextResponse } from "next/server";
import { IMPORT_EXAMPLE, IMPORT_HEADERS } from "@/lib/importer";

export function GET() {
  const csv = "﻿" + [IMPORT_HEADERS, ...IMPORT_EXAMPLE].map((r) => r.join(",")).join("\r\n") + "\r\n";
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="template-import-transaksi.csv"' },
  });
}

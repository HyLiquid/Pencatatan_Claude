"use client";

import { useRef } from "react";
import type { Period } from "@/lib/period";

import type { FilterParams } from "@/lib/filter";

/** Form filter periode + akun (dipakai halaman Laporan & Keuangan). */
export function ReportFilter({
  period,
  params,
  today,
  accounts,
  action,
}: {
  period: Period;
  params: FilterParams;
  today: string;
  accounts: { account_id: number; account_name: string }[];
  action: string;
}) {
  const periode = useRef<HTMLSelectElement>(null);
  const toCustom = () => {
    if (periode.current) periode.current.value = "custom";
  };
  return (
    <form action={action} className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
      <div>
        <label className="label" htmlFor="f-akun">Akun</label>
        <select id="f-akun" name="akun" defaultValue={params.akun ?? ""} className="input">
          <option value="">Semua akun (gabungan)</option>
          {accounts.map((a) => (
            <option key={a.account_id} value={a.account_id}>
              {a.account_name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-periode">Periode</label>
        <select ref={periode} id="f-periode" name="periode" defaultValue={period.type} className="input">
          <option value="custom">Rentang tanggal (dari–sampai)</option>
          <option value="harian">Harian</option>
          <option value="mingguan">Mingguan</option>
          <option value="bulanan">Bulanan</option>
          <option value="tahunan">Tahunan</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-from">Dari tanggal</label>
        <input id="f-from" type="date" name="from" defaultValue={period.from} className="input" onChange={toCustom} />
      </div>
      <div>
        <label className="label" htmlFor="f-to">Sampai tanggal</label>
        <input id="f-to" type="date" name="to" defaultValue={period.to} className="input" onChange={toCustom} />
      </div>
      <div>
        <label className="label" htmlFor="f-tgl">Tanggal acuan</label>
        <input id="f-tgl" type="date" name="tanggal" defaultValue={params.tanggal || today} className="input" />
      </div>
      <div className="flex items-end">
        <button className="btn-primary w-full">Tampilkan</button>
      </div>
      <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-6">
        <b>Rentang tanggal</b> memakai kolom Dari–Sampai (mis. 22 Nov – 22 Des). Harian/mingguan/bulanan/tahunan memakai tanggal acuan.
      </p>
    </form>
  );
}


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
    <form
      action={action}
      className="card mb-5 grid grid-cols-2 gap-3 p-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_repeat(3,minmax(0,1fr))_auto] lg:items-end"
    >
      <div className="col-span-2 lg:col-span-1">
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
          <option value="custom">Rentang tanggal</option>
          <option value="harian">Harian</option>
          <option value="mingguan">Mingguan</option>
          <option value="bulanan">Bulanan</option>
          <option value="tahunan">Tahunan</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-tgl">Tanggal acuan</label>
        <input id="f-tgl" type="date" name="tanggal" defaultValue={params.tanggal || today} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="f-from">Dari tanggal</label>
        <input id="f-from" type="date" name="from" defaultValue={period.from} className="input" onChange={toCustom} />
      </div>
      <div>
        <label className="label" htmlFor="f-to">Sampai tanggal</label>
        <input id="f-to" type="date" name="to" defaultValue={period.to} className="input" onChange={toCustom} />
      </div>
      <button className="btn-primary col-span-2 lg:col-span-1">Tampilkan</button>
      <p className="col-span-2 text-xs text-faint lg:col-span-6">
        Harian, mingguan, bulanan, dan tahunan dihitung dari tanggal acuan. Rentang tanggal memakai Dari–Sampai.
      </p>
    </form>
  );
}


import { addDays, addMonths, dayOfWeek, formatBulan, formatTanggal, isValidDate } from "./time";

export type PeriodType = "harian" | "mingguan" | "bulanan" | "tahunan" | "custom";

export interface Period {
  type: PeriodType;
  from: string;
  to: string;
  label: string;
}

/** Hitung rentang tanggal dari pilihan periode. `ref` = tanggal acuan (YYYY-MM-DD). */
export function resolvePeriod(
  type: string | undefined,
  ref: string,
  customFrom?: string,
  customTo?: string,
): Period {
  switch (type) {
    case "harian":
      return { type, from: ref, to: ref, label: formatTanggal(ref) };
    case "mingguan": {
      const offset = (dayOfWeek(ref) + 6) % 7; // Senin = awal minggu
      const from = addDays(ref, -offset);
      const to = addDays(from, 6);
      return { type, from, to, label: `${formatTanggal(from)} – ${formatTanggal(to)}` };
    }
    case "tahunan": {
      const y = ref.slice(0, 4);
      return { type, from: `${y}-01-01`, to: `${y}-12-31`, label: `Tahun ${y}` };
    }
    case "custom": {
      let from = customFrom && isValidDate(customFrom) ? customFrom : ref;
      let to = customTo && isValidDate(customTo) ? customTo : ref;
      if (from > to) [from, to] = [to, from];
      return { type, from, to, label: `${formatTanggal(from)} – ${formatTanggal(to)}` };
    }
    case "bulanan":
    default: {
      const from = `${ref.slice(0, 7)}-01`;
      const to = addDays(addMonths(from, 1), -1);
      return { type: "bulanan", from, to, label: formatBulan(ref.slice(0, 7)) };
    }
  }
}

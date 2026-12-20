// Semua tanggal disimpan sebagai string "YYYY-MM-DD" menurut zona Asia/Jakarta.
export const TZ = "Asia/Jakarta";

function parts(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** Tanggal hari ini (Asia/Jakarta). Bisa ditimpa lewat env FAKE_TODAY untuk pengujian. */
export function todayJakarta(now: Date = new Date()): string {
  if (process.env.FAKE_TODAY) return process.env.FAKE_TODAY;
  const p = parts(now);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Jam sekarang "HH:mm" (Asia/Jakarta). */
export function timeJakarta(now: Date = new Date()): string {
  const p = parts(now);
  return `${p.hour}:${p.minute}`;
}

/** Timestamp lengkap "YYYY-MM-DD HH:mm:ss" (Asia/Jakarta). */
export function nowJakarta(now: Date = new Date()): string {
  const p = parts(now);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function toUTC(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return fromUTC(toUTC(date)) === date;
}

export function addDays(date: string, n: number): string {
  const d = toUTC(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

/** Tambah bulan dengan clamp akhir bulan (31 Jan + 1 bulan = 28/29 Feb). */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const targetMonthIndex = m - 1 + n;
  const ty = y + Math.floor(targetMonthIndex / 12);
  const tm = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return fromUTC(new Date(Date.UTC(ty, tm, Math.min(d, lastDay))));
}

/** Selisih hari b - a. */
export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400000);
}

/** Hari dalam minggu (0 = Minggu). */
export function dayOfWeek(date: string): number {
  return toUTC(date).getUTCDay();
}

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function formatTanggal(date: string | null | undefined): string {
  if (!date) return "-";
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return `${d} ${BULAN[m - 1]} ${y}`;
}

export function formatBulan(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${BULAN[m - 1]} ${y}`;
}

export function formatRupiah(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}Rp${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
}

/** Teks durasi paket, mis. "1 hari", "2 minggu", "1 bulan". */
export function formatDurasi(months: number, days: number): string {
  if (months > 0) return `${months} bulan`;
  if (days > 0 && days % 7 === 0) return `${days / 7} minggu`;
  return `${days} hari`;
}

const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Rentang tanggal ringkas: "24 Nov – 19 Des 2026", atau "24 Des 2026 – 19 Jan 2027" bila beda tahun. */
export function formatRentang(from: string | null | undefined, to: string | null | undefined): string {
  if (!from || !to) return "-";
  const [y1, m1, d1] = from.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = to.slice(0, 10).split("-").map(Number);
  const a = `${d1} ${BULAN_PENDEK[m1 - 1]}`;
  const b = `${d2} ${BULAN_PENDEK[m2 - 1]} ${y2}`;
  return y1 === y2 ? `${a} – ${b}` : `${a} ${y1} – ${b}`;
}

/** "18 Jan 2027": tanggal ringkas untuk kolom tabel yang sempit. */
export function formatTanggalPendek(d: string | null | undefined): string {
  if (!d) return "-";
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return `${day} ${BULAN_PENDEK[m - 1]} ${y}`;
}

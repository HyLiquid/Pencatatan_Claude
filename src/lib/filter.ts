export type FilterParams = { periode?: string; tanggal?: string; from?: string; to?: string; akun?: string };

/** Baca filter akun dari query string (kosong = semua akun). */
export function parseFilter(sp: FilterParams) {
  const akun = sp.akun && /^\d+$/.test(sp.akun) ? Number(sp.akun) : null;
  return { akun };
}

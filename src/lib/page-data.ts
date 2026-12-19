import "server-only";
import { cache } from "react";
import { getDb } from "@/db";
import { getSlotsOverview } from "@/lib/subscription";
import { todayJakarta } from "@/lib/time";

/**
 * Data yang dipakai bersama oleh layout dan halaman dalam SATU permintaan.
 * React `cache` menyimpan hasilnya selama satu render server, jadi layout (lonceng notifikasi),
 * halaman, dan pilihan slot memakai hasil yang sama tanpa query ulang. Permintaan berikutnya
 * (termasuk setelah server action) selalu menghitung ulang, sehingga data tetap terkini.
 */

/** Tanggal hari ini (WIB), sama untuk layout dan halaman pada satu permintaan. */
export const requestToday = cache(() => todayJakarta());

/** Kondisi semua slot hari ini, dihitung sekali per permintaan. */
export const slotsOverviewForRequest = cache(async (today: string) => getSlotsOverview(await getDb(), today));

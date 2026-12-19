import { createClient, type Client, type InArgs, type Transaction as LibsqlTx } from "@libsql/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

type Arg = string | number | null;
type Executor = Pick<Client, "execute"> | Pick<LibsqlTx, "execute">;

/** Pembungkus kecil di atas libSQL (Turso / file SQLite lokal). */
export interface DB {
  get<T>(sql: string, ...args: Arg[]): Promise<T | undefined>;
  all<T>(sql: string, ...args: Arg[]): Promise<T[]>;
  run(sql: string, ...args: Arg[]): Promise<{ lastInsertRowid: number; changes: number }>;
  /** Jalankan fn dalam satu transaksi tulis (atomik). Di dalam transaksi, fn menerima DB yang sama. */
  tx<T>(fn: (db: DB) => Promise<T>): Promise<T>;
}

function wrap(exec: Executor, client: Client | null): DB {
  const q = async (sql: string, args: Arg[]) => exec.execute({ sql, args: args as InArgs });
  const plain = (r: Awaited<ReturnType<typeof q>>) =>
    r.rows.map((row) => Object.fromEntries(r.columns.map((c) => [c, row[c]])));
  const db: DB = {
    async get<T>(sql: string, ...args: Arg[]) {
      return plain(await q(sql, args))[0] as T | undefined;
    },
    async all<T>(sql: string, ...args: Arg[]) {
      return plain(await q(sql, args)) as T[];
    },
    async run(sql: string, ...args: Arg[]) {
      const r = await q(sql, args);
      return { lastInsertRowid: Number(r.lastInsertRowid ?? 0), changes: r.rowsAffected };
    },
    async tx<T>(fn: (db: DB) => Promise<T>) {
      if (!client) return fn(db); // sudah di dalam transaksi
      const t = await client.transaction("write");
      try {
        const out = await fn(wrap(t, null));
        await t.commit();
        return out;
      } catch (e) {
        await t.rollback().catch(() => {});
        throw e;
      } finally {
        t.close();
      }
    },
  };
  return db;
}

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customers (
  customer_id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  phone_number TEXT,
  domicile TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  account_id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_name TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 50),
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS slots (
  slot_id INTEGER PRIMARY KEY,
  account_id INTEGER REFERENCES accounts(account_id),
  slot_no INTEGER NOT NULL DEFAULT 0,
  slot_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'tersedia',
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  duration_months INTEGER NOT NULL DEFAULT 0 CHECK (duration_months >= 0),
  duration_days INTEGER NOT NULL DEFAULT 0 CHECK (duration_days >= 0),
  price INTEGER NOT NULL CHECK (price >= 0),
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS transactions (
  transaction_id TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
  slot_id INTEGER REFERENCES slots(slot_id),
  account_id INTEGER REFERENCES accounts(account_id),
  package_id INTEGER REFERENCES packages(id),
  package_name TEXT NOT NULL,
  duration_months INTEGER NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 0,
  price INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('baru','perpanjangan')),
  purchase_date TEXT NOT NULL,
  purchase_time TEXT NOT NULL,
  paid_at TEXT,
  start_date TEXT,
  end_date TEXT,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('lunas','belum_lunas')),
  subscription_status TEXT NOT NULL CHECK (subscription_status IN ('menunggu_pembayaran','aktif','berakhir','dibatalkan')),
  cancel_reason TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trx_customer ON transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_trx_slot ON transactions(slot_id, end_date);
CREATE TABLE IF NOT EXISTS hpp (
  hpp_id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER REFERENCES accounts(account_id),
  account_name TEXT NOT NULL,
  period TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  payment_date TEXT NOT NULL,
  description TEXT,
  UNIQUE (account_name, period)
);
CREATE TABLE IF NOT EXISTS operational_expenses (
  expense_id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER REFERENCES accounts(account_id),
  expense_date TEXT NOT NULL,
  category TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  description TEXT
);
CREATE TABLE IF NOT EXISTS subscription_history (
  history_id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
  transaction_id TEXT NOT NULL REFERENCES transactions(transaction_id),
  slot_id INTEGER NOT NULL REFERENCES slots(slot_id),
  previous_end_date TEXT,
  new_start_date TEXT NOT NULL,
  new_end_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  first_failure_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_trx_end ON transactions(end_date);
CREATE INDEX IF NOT EXISTS idx_trx_paid ON transactions(paid_at);
CREATE INDEX IF NOT EXISTS idx_hpp_date ON hpp(payment_date);
CREATE INDEX IF NOT EXISTS idx_opex_date ON operational_expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_hist_trx ON subscription_history(transaction_id);
CREATE INDEX IF NOT EXISTS idx_hist_customer ON subscription_history(customer_id);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity, entity_id);
`;

/**
 * Naikkan angka ini setiap kali logika migrate() diubah. Perubahan SCHEMA sudah otomatis
 * terdeteksi lewat sidik jari (hash) teksnya, jadi tidak perlu menaikkan angka untuk itu.
 */
const MIGRATION_REV = 1;

/** Sidik jari FNV-1a 32-bit (cukup untuk mendeteksi perubahan teks skema). */
function fingerprint(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Versi skema yang diharapkan kode ini. Disimpan di app_meta setelah migrasi berhasil. */
export const SCHEMA_VERSION = `${MIGRATION_REV}-${fingerprint(SCHEMA)}`;

/** Pecah SQL menjadi pernyataan terpisah (tanpa ; di dalam string). */
function statements(sql: string) {
  return sql.split(";").map((x) => x.trim()).filter(Boolean);
}

/** Jalankan beberapa pernyataan satu per satu (lebih kompatibel dengan Turso via HTTP dibanding executeMultiple). */
async function execEach(client: Client, sql: string, step: string) {
  for (const st of statements(sql)) {
    try {
      await client.execute(st);
    } catch (e) {
      throw new Error(`[db] gagal pada langkah "${step}" (${st.slice(0, 60).replace(/\s+/g, " ")}…): ${(e as Error).message}`, { cause: e });
    }
  }
}

type InitOpts = { adminUsername?: string; adminPassword?: string };

/** Buat akun pemilik bila belum ada pengguna sama sekali. */
async function ensureAdmin(db: DB, opts: InitOpts) {
  if (opts.adminUsername && opts.adminPassword)
    await db.run("INSERT OR IGNORE INTO users (username, password_hash) VALUES (?, ?)", opts.adminUsername, bcrypt.hashSync(opts.adminPassword, 10));
}

/**
 * Jalur cepat saat instance baru (cold start): satu permintaan baca untuk memastikan skema sudah versi terbaru.
 * Mengembalikan jumlah pengguna, atau null bila skema perlu dibuat/dimigrasi (database baru, versi lama, dsb.).
 */
async function schemaIsCurrent(client: Client): Promise<number | null> {
  try {
    const [meta, users] = await client.batch(
      ["SELECT value FROM app_meta WHERE key = 'schema_version'", "SELECT COUNT(*) c FROM users"],
      "read",
    );
    if (meta.rows[0]?.value !== SCHEMA_VERSION) return null;
    return Number(users.rows[0]?.c ?? 0);
  } catch {
    return null; // tabel app_meta belum ada (database lama/baru) -> jalankan inisialisasi lengkap
  }
}

/**
 * Siapkan database. Bila versi skema di app_meta sama dengan SCHEMA_VERSION, hanya satu permintaan baca
 * yang dikirim. Bila tidak (database baru, atau kode punya skema/migrasi baru), skema dibuat, migrasi
 * dijalankan, data awal diisi, lalu versinya dicatat. Migrasi juga bisa dijalankan saat deploy: `npm run migrate`.
 */
export async function initDb(client: Client, opts: InitOpts = {}) {
  const db = wrap(client, client);
  const users = await schemaIsCurrent(client);
  if (users !== null) {
    if (users === 0) await ensureAdmin(db, opts);
    return db;
  }
  return fullInit(client, opts);
}

/** Inisialisasi lengkap: buat tabel, migrasi, data awal, lalu catat versi skema. */
export async function fullInit(client: Client, opts: InitOpts = {}) {
  try {
    await client.execute("SELECT 1");
  } catch (e) {
    throw new Error(`[db] tidak bisa terhubung ke database (cek TURSO_DATABASE_URL & TURSO_AUTH_TOKEN): ${(e as Error).message}`, { cause: e });
  }
  await execEach(client, SCHEMA, "buat tabel");
  const db = wrap(client, client);
  const count = async (t: string) => ((await db.get<{ c: number }>(`SELECT COUNT(*) c FROM ${t}`))?.c ?? 0);
  try {
    await migrate(client, db);
  } catch (e) {
    throw new Error(`[db] gagal migrasi: ${(e as Error).message}`, { cause: e });
  }
  if ((await count("accounts")) === 0 && (await count("slots")) === 0) {
    // Database baru: satu akun Claude berisi 3 slot (akun lain ditambah di Pengaturan).
    await db.run("INSERT INTO accounts (account_name, capacity, created_at) VALUES ('Akun 3 User', 3, datetime('now'))");
    for (const i of [1, 2, 3])
      await db.run("INSERT INTO slots (account_id, slot_no, slot_name) VALUES (1, ?, ?)", i, `Slot ${i}`);
  }
  if ((await count("packages")) === 0) await seedPackages(db);
  if ((await count("users")) === 0) await ensureAdmin(db, opts);
  await db.run(
    "INSERT INTO app_meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    SCHEMA_VERSION,
  );
  return db;
}

export const DEFAULT_PACKAGES: [string, number, number, number][] = [
  // nama, bulan, hari, harga
  ["1 Hari", 0, 1, 20000],
  ["3 Hari", 0, 3, 50000],
  ["1 Minggu", 0, 7, 80000],
  ["2 Minggu", 0, 14, 100000],
  ["1 Bulan", 1, 0, 200000],
];

async function seedPackages(db: DB) {
  for (const [name, m, d, price] of DEFAULT_PACKAGES)
    await db.run("INSERT INTO packages (name, duration_months, duration_days, price) VALUES (?, ?, ?, ?)", name, m, d, price);
}

/** Ambil pernyataan CREATE TABLE dari SCHEMA. */
function createStmt(table: string) {
  const m = SCHEMA.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\([\\s\\S]*?\\n\\);`));
  if (!m) throw new Error(`schema ${table} tidak ditemukan`);
  return m[0];
}

/**
 * Bangun ulang tabel sesuai SCHEMA terbaru, menyalin kolom yang sama, dalam satu transaksi.
 * Data disimpan sementara di tabel "stash" tanpa constraint, tabel lama dihapus, tabel baru dibuat
 * dengan nama asli, lalu data dimasukkan kembali. defer_foreign_keys membuat pemeriksaan foreign key
 * dilakukan saat commit (ketika semua baris induk sudah kembali), sehingga aman walau foreign key aktif.
 */
async function rebuildTable(client: Client, db: DB, table: string) {
  const oldCols = (await db.all<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name);
  const stash = `${table}__stash`;
  const create = createStmt(table).replace("CREATE TABLE IF NOT EXISTS", "CREATE TABLE");
  const newCols = [...create.matchAll(/^\s{2}(\w+)\s+(?:INTEGER|TEXT)/gm)].map((m) => m[1]);
  const cols = newCols.filter((c) => oldCols.includes(c)).join(", ");
  await client.batch(
    [
      "PRAGMA defer_foreign_keys=ON",
      `DROP TABLE IF EXISTS ${stash}`,
      `CREATE TABLE ${stash} AS SELECT * FROM ${table}`,
      `DROP TABLE ${table}`,
      create,
      `INSERT INTO ${table} (${cols}) SELECT ${cols} FROM ${stash}`,
      `DROP TABLE ${stash}`,
    ],
    "write",
  );
}

/** Migrasi database lama (versi paket bulanan saja) + perbaikan migrasi sebelumnya yang gagal. */
async function migrate(client: Client, db: DB) {
  const sqlOf = async (t: string) => (await db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", t))?.sql ?? "";

  if (!(await sqlOf("packages")).includes("duration_days")) await rebuildTable(client, db, "packages");

  // --- Multi akun (versi 3 slot tetap -> akun dengan slot masing-masing) ---
  const colsOf = async (t: string) => (await db.all<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);
  if (!(await colsOf("slots")).includes("account_id")) {
    await rebuildTable(client, db, "slots");
    const hasSlots = ((await db.get<{ c: number }>("SELECT COUNT(*) c FROM slots"))?.c ?? 0) > 0;
    if (hasSlots) {
      const n = (await db.get<{ c: number }>("SELECT COUNT(*) c FROM slots"))!.c;
      await db.run("INSERT OR IGNORE INTO accounts (account_name, capacity, created_at) VALUES ('Akun 3 User', ?, datetime('now'))", n);
      const acc = (await db.get<{ account_id: number }>("SELECT account_id FROM accounts WHERE account_name='Akun 3 User'"))!.account_id;
      await db.run("UPDATE slots SET account_id=?, slot_no=slot_id WHERE account_id IS NULL", acc);
    }
  }
  // Domisili pelanggan (menggantikan nomor HP).
  if (!(await colsOf("customers")).includes("domicile")) await db.run("ALTER TABLE customers ADD COLUMN domicile TEXT");
  for (const t of ["transactions", "hpp", "operational_expenses"]) {
    if (!(await colsOf(t)).includes("account_id")) await db.run(`ALTER TABLE ${t} ADD COLUMN account_id INTEGER`);
  }
  // Isi akun untuk data lama: dari slot-nya; bila hanya ada satu akun, semua data lama milik akun itu.
  await db.run(`UPDATE transactions SET account_id = (SELECT s.account_id FROM slots s WHERE s.slot_id = transactions.slot_id)
    WHERE account_id IS NULL AND slot_id IS NOT NULL`);
  const accs = await db.all<{ account_id: number; account_name: string }>("SELECT account_id, account_name FROM accounts");
  if (accs.length === 1) {
    await db.run("UPDATE transactions SET account_id=? WHERE account_id IS NULL", accs[0].account_id);
    await db.run("UPDATE hpp SET account_id=? WHERE account_id IS NULL", accs[0].account_id);
  }
  await db.run(`UPDATE hpp SET account_id = (SELECT a.account_id FROM accounts a WHERE a.account_name = hpp.account_name)
    WHERE account_id IS NULL`);
  await db.run("CREATE INDEX IF NOT EXISTS idx_trx_account ON transactions(account_id, paid_at)");

  const trxSql = await sqlOf("transactions");
  // Rebuild jika kolom duration_days belum ada, atau referensinya rusak ke "packages_old" (bug migrasi versi sebelumnya).
  if (!trxSql.includes("duration_days") || trxSql.includes("packages_old")) await rebuildTable(client, db, "transactions");

  if (await sqlOf("packages_old")) {
    // Sisa migrasi lama: pindahkan paket bila tabel baru kosong, lalu hapus.
    const n = (await db.get<{ c: number }>("SELECT COUNT(*) c FROM packages"))?.c ?? 0;
    if (n === 0)
      await db.run("INSERT INTO packages (id, name, duration_months, duration_days, price, is_active) SELECT id, name, duration_months, 0, price, is_active FROM packages_old");
    await client.execute("DROP TABLE packages_old");
  }
  await execEach(client, SCHEMA, "pulihkan index"); // pulihkan index yang ikut terhapus

  // Ganti paket contoh lama (1/2/3 bulan) dengan paket default baru jika belum ada transaksi.
  const pk = await db.all<{ id: number; name: string; price: number }>("SELECT id, name, price FROM packages ORDER BY id");
  const oldDefault = pk.length === 3 && pk.map((p) => `${p.name}:${p.price}`).join(",") === "1 Bulan:100000,2 Bulan:190000,3 Bulan:270000";
  const trxCount = (await db.get<{ c: number }>("SELECT COUNT(*) c FROM transactions"))?.c ?? 0;
  if (oldDefault && trxCount === 0) {
    await db.run("DELETE FROM packages");
    await db.run("DELETE FROM sqlite_sequence WHERE name='packages'");
    await seedPackages(db);
  } else if (oldDefault) {
    // Sudah ada transaksi (yang menyimpan salinan nama/harga paket): ubah paket contoh lama di tempat.
    const [p1, p2, p3] = pk;
    await db.run("UPDATE packages SET name='1 Hari', duration_months=0, duration_days=1, price=20000 WHERE id=?", p2.id);
    await db.run("UPDATE packages SET name='3 Hari', duration_months=0, duration_days=3, price=50000 WHERE id=?", p3.id);
    await db.run("UPDATE packages SET name='1 Bulan', duration_months=1, duration_days=0, price=200000 WHERE id=?", p1.id);
    await db.run("INSERT INTO packages (name, duration_months, duration_days, price) VALUES ('1 Minggu', 0, 7, 80000), ('2 Minggu', 0, 14, 100000)");
  }
}

/** Buat koneksi baru (dipakai juga oleh unit test dengan url ":memory:"). */
export async function openDb(url: string, authToken?: string, opts?: InitOpts) {
  const client = createClient({ url, authToken });
  return initDb(client, opts);
}

function defaultUrl() {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL.trim();
  if (process.env.VERCEL)
    throw new Error("TURSO_DATABASE_URL belum diisi di Vercel (Settings → Environment Variables), lalu Redeploy.");
  const p = path.resolve(process.env.DATABASE_PATH || "./data/app.db");
  fs.mkdirSync(path.dirname(p), { recursive: true });
  return "file:" + p;
}

const g = globalThis as unknown as { __db?: Promise<DB> };

/** Akun pemilik awal dari env. Di produksi tidak ada password bawaan: hanya dibuat bila ADMIN_PASSWORD diisi. */
function adminFromEnv(): InitOpts {
  return {
    adminUsername: process.env.ADMIN_USERNAME || "admin",
    adminPassword: process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === "production" || process.env.VERCEL ? undefined : "admin123"),
  };
}

/** Jalankan inisialisasi lengkap + migrasi secara eksplisit (dipakai `npm run migrate`). */
export async function migrateFromEnv() {
  const client = createClient({ url: defaultUrl(), authToken: process.env.TURSO_AUTH_TOKEN?.trim() });
  try {
    await fullInit(client, adminFromEnv());
    return SCHEMA_VERSION;
  } finally {
    client.close();
  }
}

export function getDb(): Promise<DB> {
  if (!g.__db) {
    g.__db = openDb(defaultUrl(), process.env.TURSO_AUTH_TOKEN?.trim(), adminFromEnv()).catch((e) => {
      g.__db = undefined;
      throw e;
    });
  }
  return g.__db;
}

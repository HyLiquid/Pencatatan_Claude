import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

export type DB = Database.Database;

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
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS slots (
  slot_id INTEGER PRIMARY KEY CHECK (slot_id BETWEEN 1 AND 3),
  slot_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'tersedia'
);
CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  duration_months INTEGER NOT NULL CHECK (duration_months > 0),
  price INTEGER NOT NULL CHECK (price >= 0),
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS transactions (
  transaction_id TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
  slot_id INTEGER REFERENCES slots(slot_id),
  package_id INTEGER REFERENCES packages(id),
  package_name TEXT NOT NULL,
  duration_months INTEGER NOT NULL,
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
  account_name TEXT NOT NULL,
  period TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  payment_date TEXT NOT NULL,
  description TEXT,
  UNIQUE (account_name, period)
);
CREATE TABLE IF NOT EXISTS operational_expenses (
  expense_id INTEGER PRIMARY KEY AUTOINCREMENT,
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
`;

export function initDb(db: DB, opts: { adminUsername?: string; adminPassword?: string } = {}) {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);

  const slotCount = (db.prepare("SELECT COUNT(*) c FROM slots").get() as { c: number }).c;
  if (slotCount === 0) {
    const ins = db.prepare("INSERT INTO slots (slot_id, slot_name, status) VALUES (?, ?, 'tersedia')");
    for (const i of [1, 2, 3]) ins.run(i, `Slot ${i}`);
  }
  const pkgCount = (db.prepare("SELECT COUNT(*) c FROM packages").get() as { c: number }).c;
  if (pkgCount === 0) {
    const ins = db.prepare("INSERT INTO packages (name, duration_months, price) VALUES (?, ?, ?)");
    ins.run("1 Bulan", 1, 100000);
    ins.run("2 Bulan", 2, 190000);
    ins.run("3 Bulan", 3, 270000);
  }
  const userCount = (db.prepare("SELECT COUNT(*) c FROM users").get() as { c: number }).c;
  if (userCount === 0 && opts.adminUsername && opts.adminPassword) {
    db.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)").run(
      opts.adminUsername,
      bcrypt.hashSync(opts.adminPassword, 10),
    );
  }
}

export function dbPath() {
  return path.resolve(process.env.DATABASE_PATH || "./data/app.db");
}

const g = globalThis as unknown as { __db?: DB };

export function getDb(): DB {
  if (!g.__db) {
    const p = dbPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const db = new Database(p);
    initDb(db, {
      adminUsername: process.env.ADMIN_USERNAME || "admin",
      adminPassword: process.env.ADMIN_PASSWORD || "admin123",
    });
    g.__db = db;
  }
  return g.__db;
}

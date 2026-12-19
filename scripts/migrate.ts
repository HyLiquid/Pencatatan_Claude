// Jalankan: npm run migrate  -> buat tabel / jalankan migrasi pada database di .env (atau env Vercel), lalu catat versi skema.
// Opsional: aplikasi tetap memigrasi sendiri saat permintaan pertama bila versi skema belum cocok.
import { migrateFromEnv } from "../src/db";

migrateFromEnv()
  .then((v) => console.log(`Database siap (versi skema ${v}).`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

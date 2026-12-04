# Tahap 01 — Model sistem

Artefak `TM_SYSTEM_MODEL`, model `claude-sharing-deep-web` revisi `r01` (induk `r00`), status `partial`. Sumber kebenaran: [`01-system-model.json`](01-system-model.json).

## Cakupan inspeksi

Inventaris sumber dikumpulkan di tahap 00 (commit 889e343) dan dibawa utuh: 31 file dibaca penuh (semua file fokus Anda, seluruh `lib/`, `api/`, `db/`), 5 input sebagian, isi halaman/komponen hanya dicari polanya. Dikecualikan: `node_modules`, `.next`, `data/`, `.env`. Working tree tidak dicek (filter Git LFS). Batas belum terpetakan: cache edge Vercel (G-EDGE), koneksi ke Turso (G-DBLINK).

## Isi

- assets: A-APP, A-DB, A-BROWSER
- actors: AC-OWNER, AC-ANON, AC-XSITE, AC-TOKEN, AC-OPERATOR
- data: D-CUST, D-FIN, D-CRED, D-SECRET, D-BACKUP, D-AUDIT, D-HEALTH, D-IMPORT
- zones: Z-NET, Z-ORIGIN, Z-EDGE, Z-APP, Z-DB, Z-SHEET
- boundaries: B-NET-EDGE, B-EDGE-APP, B-XSITE, B-APP-DB, B-EXPORT
- flows: F-LOGIN, F-ACTION, F-IMPORT, F-HEALTH, F-BACKUP, F-EXPORT, F-PAGES, F-PING, F-SHEET, F-DB
- entry_points: EP-LOGIN, EP-ACTIONS, EP-IMPORT, EP-HEALTH, EP-BACKUP, EP-EXPORT, EP-PING, EP-PAGES
- states: ST-SESSION, ST-SIGNEDOUT, ST-PWCHANGED
- dependencies: DEP-NEXT, DEP-JOSE, DEP-BCRYPT, DEP-EXCELJS, DEP-TURSO, DEP-VERCEL
- Kontrol yang terlihat di kode (status implemented, belum diuji): C-JWT, C-COOKIE, C-MIDDLEWARE, C-REQUIREUSER, C-BCRYPT, C-PARAMSQL, C-INERT-HTML, C-BACKUPSCOPE, C-IDLE, C-IMPORTLIMIT, C-NOTHIRDPARTY.

Satu peran saja (pemilik). Batas utama: internet→middleware edge, edge→fungsi (pemeriksaan kedua hanya di action dan layout), lintas situs→origin, app→Turso, file ekspor→spreadsheet.

## Perubahan terhadap induk

80 deklarasi perubahan.

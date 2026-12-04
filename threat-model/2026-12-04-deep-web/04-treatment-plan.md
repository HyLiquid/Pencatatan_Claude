# Tahap 04 — Perlakuan dan validasi

Artefak `TM_TREATMENT_PLAN`, model `claude-sharing-deep-web` revisi `r04` (induk `r03`), status `partial`. Sumber kebenaran: [`04-treatment-plan.json`](04-treatment-plan.json).

## Cakupan inspeksi

Inventaris sumber dikumpulkan di tahap 00 (commit 889e343) dan dibawa utuh: 31 file dibaca penuh (semua file fokus Anda, seluruh `lib/`, `api/`, `db/`), 5 input sebagian, isi halaman/komponen hanya dicari polanya. Dikecualikan: `node_modules`, `.next`, `data/`, `.env`. Working tree tidak dicek (filter Git LFS). Batas belum terpetakan: cache edge Vercel (G-EDGE), koneksi ke Turso (G-DBLINK).

## Usulan perlakuan (semua proposed)

- **TR-001** (T-001): Fail closed: in production the app refuses to start, or to issue and accept sessions, without a strong signing secret, so no publicly known key can sign sessions.
- **TR-002** (T-004, T-001): Reduce anonymous health output to a liveness signal; move configuration presence and error details behind authentication or into server logs.
- **TR-003** (T-002, T-003): Constrain credential guessing and default credentials: throttle repeated failed logins per account and source, require a stronger password, equalize login timing, and never seed a known default password in production (force a first-login change).
- **TR-004** (T-005): Make authority revocable: bind tokens to a server-side session or a per-user token version so logout, password change and 'sign out everywhere' invalidate outstanding tokens; add an absolute session lifetime on top of the sliding window.
- **TR-005** (T-006): Defense in depth for private data: every API handler and page that returns customer or finance data verifies the session itself, independent of middleware.
- **TR-006** (T-007): Keep GET free of side effects and confirm cross-site rejection: record backup downloads through a non-GET step, and confirm the framework Origin/Host check covers all server actions.
- **TR-007** (T-008): Keep exported customer text inert in spreadsheets: neutralize cells beginning with formula-trigger characters in CSV and store XLSX cells as plain strings.
- **TR-008** (T-006): Constrain recipients of private responses: mark backup, export and page responses non-storable by shared caches.
- **TR-009** (T-009): Refuse debug/test overrides in production: ignore or reject INSECURE_COOKIE and FAKE_TODAY outside development and tests.

## Verifikasi (semua not_run)

- **V-001** (T-001): On a caller-authorized staging deployment without AUTH_SECRET, start the app and request /dashboard and /api/backup with a JWT signed by the source fallback string.
- **V-002** (T-004): Signed-out GET /api/health on staging with the database reachable and with the database URL deliberately broken.
- **V-003** (T-002, T-003): Against caller-authorized staging with a synthetic account, send a series of failed logins from one source, compare timing for existing and unknown usernames, and initialize a fresh database without ADMIN_PASSWORD.
- **V-004** (T-005): With two synthetic sessions A and B for the owner, copy B's cookie, then sign out everywhere / change the password in A; replay B's cookie against a page and a server action.
- **V-005** (T-006): In a test build with middleware disabled, request /api/backup, /api/export/riwayat and a page signed out.
- **V-006** (T-007): From a caller-authorized foreign origin, with a synthetic owner signed in, submit a cross-site POST to a server action and a top-level GET to /api/backup; compare database and audit state before and after.
- **V-007** (T-008): Create a synthetic customer whose name begins with a formula trigger, export CSV and XLSX for riwayat and laporan, and inspect raw cell content.
- **V-008** (T-006): With a synthetic owner and a signed-out client, request /api/backup and one page twice as the owner through the production edge, then as the signed-out client via the same URL; record Cache-Control, Vary and cache-hit headers.
- **V-009** (T-009): On staging built for production with INSECURE_COOKIE=1 and FAKE_TODAY set, sign in and inspect the Set-Cookie flags and the displayed business date.

Risiko R-001–R-009 belum diberi peringkat (tidak ada rubrik). Usulan skala ada di DEC-RUBRIC (proposed, pemilik dan tanggal tidak diketahui).

## Perubahan terhadap induk

35 deklarasi perubahan.

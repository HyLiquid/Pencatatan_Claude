# Tahap 02 — Analisis ancaman

Artefak `TM_ANALYSIS`, model `claude-sharing-deep-web` revisi `r02` (induk `r01`), status `partial`. Sumber kebenaran: [`02-analysis.json`](02-analysis.json).

## Cakupan inspeksi

Inventaris sumber dikumpulkan di tahap 00 (commit 889e343) dan dibawa utuh: 31 file dibaca penuh (semua file fokus Anda, seluruh `lib/`, `api/`, `db/`), 5 input sebagian, isi halaman/komponen hanya dicari polanya. Dikecualikan: `node_modules`, `.next`, `data/`, `.env`. Working tree tidak dicek (filter Git LFS). Batas belum terpetakan: cache edge Vercel (G-EDGE), koneksi ke Turso (G-DBLINK).

## Ancaman

- **T-001** (evidenced_weakness, medium): If AUTH_SECRET is unset in the deployment, sessions are signed with a hard-coded fallback string present in source. An anonymous client confirms this through GET /api/health (auth_secret_terisi=false), mints an HS256 JWT with any sub, and passes both middleware and requireUser, obtaining full owner authority including /api/backup.
- **T-002** (design_hypothesis, medium): An anonymous client guesses the owner password through loginAction, which has no attempt counting, delay or lockout; minimum length is 6. Because bcrypt runs only for existing usernames, response timing may reveal a valid username.
- **T-003** (evidenced_weakness, low): If ADMIN_PASSWORD is unset when the database is first initialized, the owner account receives the publicly documented default password, in any environment including Vercel.
- **T-004** (evidenced_weakness, high): GET /api/health is exempt from authentication and returns configuration-presence booleans, the database host and raw database error text, giving anonymous reconnaissance that confirms T-001 preconditions.
- **T-005** (design_hypothesis, medium): Sessions are stateless and cannot be revoked: logout deletes only the local cookie and a password change leaves other tokens valid. With sliding renewal, a copied token used once per idle window remains valid indefinitely.
- **T-006** (design_hypothesis, low): Private data routes rely on one gate: /api/backup and /api/export have no in-handler session check, and pages rely on the layout plus middleware. A matcher change, a new route under an excluded 'icon' prefix, or a middleware-bypass defect exposes the full customer and finance dump to anonymous clients.
- **T-007** (design_hypothesis, low): A cross-site page attempts unintended state change while the owner is signed in. GET /api/backup has a side effect (audit row) and Lax cookies accompany top-level cross-site navigation; POST server actions depend on SameSite=Lax and the framework's Origin check, which was not inspected.
- **T-008** (design_hypothesis, low): Customer-controlled text (names, notes, cancel reasons, CSV-imported values) is written into CSV exports and report descriptions without neutralizing leading = + - @; opened in a spreadsheet, a crafted value is interpreted as a formula.
- **T-009** (evidenced_weakness, low): Debug and test switches are honored in any environment: INSECURE_COOKIE=1 drops the Secure flag and FAKE_TODAY freezes the business date. If either is set in production, the session cookie can travel over plain HTTP and subscription expiry/slot release is wrong.

Lensa gaya STRIDE dan delapan cek web dicatat sebagai coverage (method_ref null); tidak ada metode terdaftar yang dijalankan.

## Perubahan terhadap induk

37 deklarasi perubahan.

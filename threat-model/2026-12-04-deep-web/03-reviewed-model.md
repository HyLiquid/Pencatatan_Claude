# Tahap 03 — Tantangan dan konsolidasi

Artefak `TM_REVIEWED_MODEL`, model `claude-sharing-deep-web` revisi `r03` (induk `r02`), status `partial`. Sumber kebenaran: [`03-reviewed-model.json`](03-reviewed-model.json).

## Cakupan inspeksi

Inventaris sumber dikumpulkan di tahap 00 (commit 889e343) dan dibawa utuh: 31 file dibaca penuh (semua file fokus Anda, seluruh `lib/`, `api/`, `db/`), 5 input sebagian, isi halaman/komponen hanya dicari polanya. Dikecualikan: `node_modules`, `.next`, `data/`, `.env`. Working tree tidak dicek (filter Git LFS). Batas belum terpetakan: cache edge Vercel (G-EDGE), koneksi ke Turso (G-DBLINK).

## Hasil tantangan

- **T-001** → medium: Challenged: alternative explanation is that AUTH_SECRET is set (README step 3), which defeats the scenario; nothing in evidence shows it is set, and the health endpoint makes the precondition cheaply checkable. Bypass of C-JWT is exactly the unset-key case. Stays open at medium; decided by G-DEPLOYENV.
- **T-002** → medium: Challenged: bcrypt (cost 10) bounds the attempt rate per request but not in aggregate; platform throttling would defeat it but is unobserved (G-RATELIMIT). Timing difference for unknown usernames slightly strengthens reachability. Stays medium.
- **T-005** → low: Challenged: token theft requires device or network access; httpOnly (C-COOKIE) and absence of raw-HTML sinks (C-INERT-HTML) remove the common script-theft path, and Secure blocks network capture unless T-009 applies. Weakened to low; the revocation gap itself is confirmed by code.
- **T-006** → low: Challenged: current matcher regex covers /api/backup and /api/export; the 'icon' exclusion only affects paths beginning with icon, none of which are data routes today. A second check exists for actions and layout but not for API handlers. Remains a defense-in-depth hypothesis at low.
- **T-007** → low: Challenged: cross-site POST subrequests do not carry a Lax cookie and cross-site iframes do not either, so clickjacking and form-post CSRF lack the session; remaining paths are top-level GET (backup audit side effect, download only) and any framework Origin-check gap. Stays low.

Tidak ada ancaman yang digabung atau dipensiunkan; tidak ada konflik antar sumber. Gap baru: G-CHAL-RUNTIME (tantangan hanya dari kode), G-CHAL-SUPPLY (rantai pasok tidak ditantang). Semua ancaman tetap open.

## Perubahan terhadap induk

20 deklarasi perubahan.

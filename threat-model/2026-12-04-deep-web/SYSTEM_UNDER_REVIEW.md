SYSTEM_UNDER_REVIEW

Bundle: claude-sharing (PROJECT_ROOT), revision 889e343e978e30147fbeb41d2b3b156e3fde71c4; working tree not_checked: Git LFS clean/process filters are configured, so status and working-tree diff were skipped. Files were read from disk.
Run: mode deep; review scope security; architecture web (caller-named; selector not run); METHODS []; PRIVACY_PROFILES []; method schedule: none (no fragments between stage 01 and 02). Library: installed Grim Prompter clone, revision 2a94457. Selected prompts: runbook.md, deep/web/README.md, deep/web/00-scope-and-evidence.md, deep/web/01-system-model.md, deep/web/02-threat-analysis.md, deep/web/03-challenge-and-consolidate.md, deep/web/04-treatment-and-validation.md, deep/web/05-report-and-handoff.md. RUN_DIR = threat-model/2026-12-04-deep-web/. Prior runs (2026-12-04-quick-web, -quick-web-2) were not named as inputs and were not used.
Purpose (caller, E24): find security risks before the single-owner app is used seriously. Primary architecture: web.
Scope: src/ with focus on middleware.ts, lib/session.ts, app/actions.ts, app/api/, db/; Login, session lifecycle and middleware gate; Server actions and API routes; CSV/XLSX exports, JSON backup and CSV import; App-to-database link at design level; Deployment configuration as described by README and code.  Out of scope: node_modules; .next; data/; .env and any secret value; Vercel and Turso platform internals; Privacy/regulatory analysis (not requested); Business-rule correctness without a security consequence.

E1 — documentation claim
Locator: README.md:1-83. Single-owner dashboard on Next.js 15 App Router with Server Actions and libSQL/Turso, deployed on Vercel with env vars AUTH_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD, TURSO_*; Secure cookie in production; idle logout with matching server expiry; JSON backup; all changes in audit_logs. Documented default local credential admin/[REDACTED:default-password]. Limitation: Documentation claim; deployment not observed.

E2 — implementation observation
Locator: src/lib/session.ts:11-14. JWT signing key falls back to a hard-coded string [REDACTED:fallback-signing-secret] when AUTH_SECRET is unset or empty; no production guard.

E3 — implementation observation
Locator: src/lib/session.ts:1-48. HS256 JWT (jose) with sub=username, iat, exp = idle window (1..1440 min, default 30); cookie csms_session httpOnly, SameSite=Lax, Secure when NODE_ENV=production unless INSECURE_COOKIE=1, path /, maxAge = idle window.

E4 — implementation observation
Locator: src/middleware.ts:1-26. Middleware exempts /api/health and /manifest.webmanifest; otherwise requires a valid session (401 JSON for /api/*, redirect to /login otherwise); re-signs the cookie when the token is older than 60 s; matcher excludes _next/static, _next/image, favicon.ico and any path beginning with icon or apple-icon.

E5 — implementation observation
Locator: src/app/api/health/route.ts:1-25. Unauthenticated GET returns whether TURSO_DATABASE_URL, TURSO_AUTH_TOKEN and AUTH_SECRET are set, the database host, slot/package counts, and on failure the raw error message and cause.

E6 — implementation observation
Locator: src/app/api/backup/route.ts:1-18; src/lib/backup.ts:1-19. GET /api/backup writes an audit row then returns a JSON dump of customers, slots, packages, transactions, subscription_history, hpp, operational_expenses and audit_logs (users excluded); no in-handler authentication; no explicit Cache-Control.

E7 — implementation observation
Locator: src/app/api/export/[type]/route.ts:1-139. GET export of transaction history or finance report as CSV/XLSX; no in-handler authentication; CSV escaping quotes cells containing quote, comma, newline or semicolon but does not neutralize leading = + - @; no explicit Cache-Control.

E8 — implementation observation
Locator: src/app/actions.ts:1-350. All mutating server actions run through run(), which calls requireUser() first; inputs parsed from FormData and validated; unexpected errors return the raw error message to the client; loginAction and logoutAction do not call requireUser.

E9 — implementation observation
Locator: src/app/actions.ts:66-80. loginAction looks up the username and runs bcrypt compare only when the user exists, then sets the session cookie; no attempt counting, delay or lockout; logoutAction only deletes the cookie.

E10 — implementation observation
Locator: src/app/actions.ts:82-96. changePasswordAction verifies the current password, minimum length 6, updates the hash; no invalidation of other existing session tokens.

E11 — implementation observation
Locator: src/db/index.ts:168-193,312-334. First init seeds an admin from ADMIN_USERNAME/ADMIN_PASSWORD, falling back to admin/[REDACTED:default-password] when unset; the fallback applies in every environment, including Vercel.

E12 — implementation observation
Locator: src/db/index.ts:1-334. libSQL client wrapper with bound arguments and write transactions; schema has users without roles, customers with name/phone/notes, transactions, hpp, operational_expenses, subscription_history, audit_logs without an actor column; migrations interpolate only fixed table names.

E13 — implementation observation
Locator: src/lib/queries.ts:1-105. Transaction listing binds every filter value; LIMIT interpolated only from a floored number.

E14 — implementation observation
Locator: src/app/(app)/layout.tsx:1-97. App layout calls requireUser() and then runs syncStatuses (database UPDATEs) on every render before showing pages.

E15 — implementation observation
Locator: src/lib/auth.ts:1-10. requireUser verifies the JWT and returns the username without a database lookup.

E16 — implementation observation (partial)
Locator: package-lock.json:4457-4460. next locked at 15.5.29. Limitation: Bounded search of the lockfile only.

E17 — implementation observation
Locator: .gitignore:1-10. .env, data/*.db, data/backups and threat-model/ are git-ignored.

E18 — implementation observation
Locator: src/components/idle.tsx:1-107. Client idle timer via localStorage calls logoutAction on timeout; 'stay signed in' calls /api/ping to refresh the cookie.

E19 — implementation observation (partial)
Locator: src/** (pattern search). No matches for dangerouslySetInnerHTML, innerHTML, <script, eval(, new Function; external URLs only in comments; customer fields rendered as JSX text and in window.confirm strings. Limitation: Search plus partial component reads; not every component body read.

E20 — implementation observation
Locator: src/lib/importer.ts:1-182; src/app/actions.ts:314-332. CSV import (upload max 2 MB or pasted text) parsed by a custom parser; per-row validation; customers matched or created by name; error messages echo cell values to the owner.

E21 — implementation observation
Locator: .env.example:1-15. Env template: placeholder AUTH_SECRET, ADMIN_USERNAME admin, ADMIN_PASSWORD [REDACTED:default-password], empty Turso vars, INSECURE_COOKIE, SESSION_IDLE_MINUTES=30.

E22 — implementation observation
Locator: src/lib/subscription.ts:1-750. Business logic: create/pay/cancel/delete/edit/end transactions and account changes run in db.tx with bound arguments; logAudit stores entity, action, summary, before/after JSON and timestamp but no acting user.

E23 — caller claim
Locator: session:caller-request. Caller requested '/threat-model deep web': deep six-stage path, web architecture, no methods or profiles.

E24 — caller claim
Locator: session:caller-scope-statement. Caller: Next.js App Router on Vercel with Turso, used by one business owner for transactions, Claude account slots and finance; goal: find security risks before serious use; focus src/ (middleware.ts, lib/session.ts, app/actions.ts, app/api/, db/); out of scope node_modules, .next, data/; never read .env or display tokens/secrets.

E25 — implementation observation (partial)
Locator: src/app/(app)/*/page.tsx (search); src/app/(app)/pelanggan/[id]/page.tsx:1-40. No (app) page calls requireUser itself; pages rely on the layout check and middleware; the customer page parses Number(id) and binds it. Limitation: Page bodies searched, not read in full.

E26 — implementation observation (partial)
Locator: src/components/client.tsx:1-135; src/components/transactions.tsx (search); src/components/slots.tsx (search); src/components/ui.tsx (search). ActionForm renders results and errors as text; customer name, cancel reason and notes are rendered as JSX text or input defaultValue; customer name appears in window.confirm plain-text prompts. Limitation: Component bodies not fully read.

E27 — implementation observation
Locator: src/lib/finance.ts:1-156; src/lib/period.ts:1-45; src/lib/filter.ts:1-7. Finance SQL interpolates only fixed column names; account filter digits-only; period dates validated; report detail descriptions include customer names.

E28 — implementation observation
Locator: src/lib/time.ts:1-105. todayJakarta returns process.env.FAKE_TODAY when set, in any environment; isValidDate enforces YYYY-MM-DD round-trip.

E29 — implementation observation
Locator: src/app/layout.tsx:1-33; src/app/manifest.ts:1-19; next.config.mjs:1-5. No third-party scripts, fonts or analytics; system font stack; next.config sets only serverExternalPackages (no custom security headers).

G-DEPLOYENV — Unknown: Whether production sets AUTH_SECRET and ADMIN_PASSWORD, and whether INSECURE_COOKIE or FAKE_TODAY are set (code fallbacks/overrides apply otherwise). Needed: Names-only listing of Vercel production env vars, or an authorized read of /api/health booleans.
G-RATELIMIT — Unknown: Any platform-level rate limiting or bot protection in front of the login action. Needed: Vercel firewall/WAF configuration evidence.
G-FRAMEWORK — Unknown: Framework-provided protections not inspected: Next.js 15.5.29 server-action Origin/Host check, default Cache-Control on dynamic route handlers, and whether a layout redirect prevents page data from being sent. Needed: Framework documentation for the locked version or an authorized observation of headers and cross-origin action rejection.
G-UIREAD — Unknown: Page and component bodies searched and partially read only. Needed: Full read of src/app/(app)/*/page.tsx and src/components/*.tsx.
G-WORKTREE — Unknown: Working-tree cleanliness not checked (Git LFS filters). Needed: Caller-authorized git status, or confirmation that the tree matches 889e343 apart from .gitignore.
G-PACK — Unknown: No secure-coding pack for Next.js/Node.js supplied. Needed: An exact resolved secure-coding pack with provenance.
G-Q-AUTHORITY — Unknown: Web evidence question: what establishes that the owner intended each state-changing request beyond holding the session cookie? Needed: Observation of cross-origin request handling for server actions and GET routes.
G-Q-CACHE — Unknown: Web evidence question: which private responses (backup, exports, pages) can be reused by an edge or shared cache, and for whom? Needed: Response headers from an authorized request through the production edge.
G-Q-SIGNOUT — Unknown: Web evidence question: what happens to already-issued tokens on signout, password change or idle expiry? Needed: Replay observation of a copied token after each transition.

Inspection coverage: discovery via git ls-files at 889e343 (59 tracked files) plus directory listing and pattern searches; all caller focus files read in full.
Files inspected (full read, this run): src/middleware.ts, src/lib/session.ts, src/lib/auth.ts, src/app/actions.ts, src/app/api/backup/route.ts, src/app/api/health/route.ts, src/app/api/ping/route.ts, src/app/api/import-template/route.ts, src/app/api/export/[type]/route.ts, src/db/index.ts, src/lib/subscription.ts, src/lib/finance.ts, src/lib/importer.ts, src/lib/queries.ts, src/lib/backup.ts, src/lib/period.ts, src/lib/filter.ts, src/lib/time.ts, src/lib/utils.ts, src/components/idle.tsx, src/app/login/page.tsx, src/app/layout.tsx, src/app/(app)/layout.tsx, src/app/page.tsx, src/app/manifest.ts, README.md, .env.example, .gitignore, next.config.mjs, package.json, scripts/backup.ts.
Files partially inspected: src/components/client.tsx (rev 889e343; lines 1-135 of 435 read in stage 00); src/app/(app)/pelanggan/[id]/page.tsx (rev 889e343; lines 1-40 of 135 read in stage 00); package-lock.json (rev 889e343; search for the next entry only); src/app/(app)/*/page.tsx and src/components/{transactions,slots,ui,nav,report-filter}.tsx (pattern searches) (rev 889e343; grep for requireUser, searchParams, links, actions, rendered customer fields in stage 00).
Files or areas not inspected: bodies of src/app/(app)/{dashboard,import,keuangan,laporan,pelanggan,pengaturan,riwayat,slot,transaksi}/page.tsx — Context budget; rendering assessed through search and partial reads.; bodies of src/components/{transactions,slots,ui,nav,report-filter}.tsx and src/components/ui/* — Context budget.; tests/*, tailwind.config.ts, postcss.config.mjs, tsconfig.json, vitest.config.ts, public/* — Not boundary material or binary icons.; node_modules/, .next/, data/ — Out of scope per caller (E24).; .env — Caller instruction: never read .env; secret file.; git working-tree status — Git LFS clean/process filters configured; runbook forbids status/working-tree diff.; prior runs threat-model/2026-12-04-quick-web and -quick-web-2 — Runbook: prior runs read only when the caller names them; this run collected evidence independently..
Unmapped trust boundaries: (U1) Vercel edge/CDN caching of private responses — no configuration or headers observed. (U2) app-to-Turso link transport and token scope — not observed.
Redactions: [REDACTED:default-password] — documented default admin password in README.md:35, .env.example:5, src/db/index.ts:327. [REDACTED:fallback-signing-secret] — hard-coded JWT fallback string in src/lib/session.ts:12. .env never opened; no other secret values encountered.

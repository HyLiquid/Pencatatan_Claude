SYSTEM_UNDER_REVIEW

Bundle: claude-sharing (Next.js app in PROJECT_ROOT), revision 889e343e978e30147fbeb41d2b3b156e3fde71c4; working tree not_checked: Git clean/process filters (filter.lfs.clean, filter.lfs.process) are configured, so `git status` and working-tree diffs were skipped under the runbook filter rule. Caller session context (not a Git observation by this run) reported `.gitignore` as modified; the on-disk `.gitignore` read in this run contains a `threat-model/` entry.
Run: mode quick; review scope security; architecture web (named by caller); methods []; privacy profiles []; PROJECT_ROOT = project working directory (safe label "project"); LIBRARY_ROOT = installed Grim Prompter clone (safe label "grim-prompter"), library revision 2a94457; selected prompts: runbook.md, quick/web.md. RUN_DIR = threat-model/2026-12-04-quick-web/.
Method schedule: none (METHODS empty). No scheduled method fragments. No regulatory profiles.
Purpose: design-level security threat model of the web application for its owner/developer. Primary architecture: web (caller-named; architecture selector not run).
Scope: Next.js App Router application: login, session cookie/JWT, middleware gate, server actions (transactions, customers, HPP, expenses, packages, slots, accounts, import, password change), API routes (/api/health, /api/ping, /api/backup, /api/export/[type], /api/import-template), CSV/XLSX exports, JSON backup, libSQL/Turso data store, deployment model (Vercel + Turso per README).
Out of scope: Vercel/Turso platform internals; node_modules / dependency source (excluded as vendor tree); .env (secret file, never opened); live deployment configuration; business-rule correctness unrelated to security; privacy/regulatory analysis (not requested).

E1 — documentation claim
Locator: README.md:1-83. Single-owner management dashboard (Next.js 15, Server Actions, libSQL/Turso, Asia/Jakarta). Deploy on Vercel with env vars TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, AUTH_SECRET (min 32 chars), ADMIN_USERNAME, ADMIN_PASSWORD; tables and admin account created on first page load. Cookie Secure in production; INSECURE_COOKIE=1 for local HTTP. Idle logout SESSION_IDLE_MINUTES (default 30), server session expires with same limit. Backup via Settings (JSON) or `npm run backup`. All changes logged to audit_logs. Documented default local credential: admin / [REDACTED:default-password].

E2 — implementation observation
Locator: src/lib/session.ts:11-14. Signing key = process.env.AUTH_SECRET, or a hard-coded fallback string [REDACTED:fallback-signing-secret] when AUTH_SECRET is unset/empty. No production guard observed.

E3 — implementation observation
Locator: src/lib/session.ts:16-48. Session = HS256 JWT (jose) with sub=username, iat, exp = idle minutes (1..1440, default 30). Cookie options: httpOnly, SameSite=Lax, Secure when NODE_ENV=production unless INSECURE_COOKIE=1, path /, maxAge = idle window.

E4 — implementation observation
Locator: src/middleware.ts:4-26. Middleware exempts /api/health and /manifest.webmanifest; otherwise requires a valid session (401 JSON for /api/*, redirect to /login otherwise). Sliding renewal: re-signs the cookie when token older than 60 s. Matcher excludes _next/static, _next/image, favicon.ico and paths starting with "icon"/"apple-icon".

E5 — implementation observation
Locator: src/app/api/health/route.ts:7-24. Unauthenticated GET returns whether TURSO_DATABASE_URL, TURSO_AUTH_TOKEN and AUTH_SECRET are set (booleans), the database host name, slot/package counts, and on failure the raw error message and cause.

E6 — implementation observation
Locator: src/app/api/backup/route.ts:8-17; src/lib/backup.ts:3-10. GET /api/backup writes an audit row then returns a JSON dump of customers, slots, packages, transactions, subscription_history, hpp, operational_expenses, audit_logs (users table excluded). No authentication check inside the handler; no explicit Cache-Control header set.

E7 — implementation observation
Locator: src/app/api/export/[type]/route.ts:14-20, 39-139. GET export of transaction history or financial report as CSV/XLSX; filters from query string. No in-handler authentication. CSV escaping quotes cells containing quote/comma/newline/semicolon; no neutralization of leading =, +, -, @ characters. No explicit Cache-Control header.

E8 — implementation observation
Locator: src/app/actions.ts:38-53. All mutating server actions go through run(), which calls requireUser() first; unexpected errors return "Terjadi kesalahan: " + raw error message to the client.

E9 — implementation observation
Locator: src/app/actions.ts:66-80. loginAction: username lookup + bcrypt.compareSync, then sets signed session cookie. No attempt counting, delay or lockout observed in application code. logoutAction deletes the cookie only (no server-side token revocation).

E10 — implementation observation
Locator: src/app/actions.ts:82-96. changePasswordAction verifies current password, min length 6, updates hash; no invalidation of other existing session tokens observed.

E11 — implementation observation
Locator: src/db/index.ts:168-193, 321-334. On first DB init with empty users table, seeds admin user from ADMIN_USERNAME/ADMIN_PASSWORD, falling back to "admin" / [REDACTED:default-password] when env vars are unset.

E12 — implementation observation
Locator: src/db/index.ts:51-150. Schema: users(username, password_hash) with no role column; customers(name, phone, notes); transactions; hpp; operational_expenses; subscription_history; audit_logs(entity, entity_id, action, summary, before_json, after_json, created_at) with no actor column.

E13 — implementation observation
Locator: src/lib/queries.ts:31-88. Transaction listing builds WHERE clauses with bound parameters; LIMIT interpolated only from Math.floor of a numeric option.

E14 — implementation observation
Locator: src/app/(app)/layout.tsx:27-32. App layout calls requireUser() before rendering pages under (app).

E15 — implementation observation
Locator: src/lib/auth.ts:6-10. requireUser() verifies the JWT and returns the username; it does not look the user up in the database.

E16 — configuration observation
Locator: package-lock.json:4457-4460 (bounded search hit). next resolved at 15.5.29.

E17 — configuration observation
Locator: .gitignore:1-10. Ignores .env, data/*.db, data/backups, threat-model/.

E18 — implementation observation
Locator: src/components/idle.tsx:14-107. Client idle timer shared across tabs in localStorage; on timeout calls logoutAction("idle"); "stay signed in" calls /api/ping to refresh the cookie.

E19 — implementation observation (search-only)
Locator: src/** (Grep). No matches for dangerouslySetInnerHTML, innerHTML, <script, eval(, new Function; external URLs appear only in comments/SVG namespace. Search coverage only; JSX files not fully read.

E20 — implementation observation
Locator: src/app/actions.ts:314-332; src/lib/importer.ts:1-60. CSV import from upload (max 2 MB) or pasted text; custom CSV parser; rows passed to createTransaction.

E21 — configuration observation
Locator: .env.example:1-15. Template with placeholder AUTH_SECRET, ADMIN_USERNAME admin, ADMIN_PASSWORD [REDACTED:default-password], empty Turso vars, INSECURE_COOKIE, SESSION_IDLE_MINUTES=30.

E22 — implementation observation
Locator: src/lib/subscription.ts:83-101. logAudit inserts entity/action/summary/before/after/timestamp; no acting user recorded.

E23 — caller claim
Locator: session request "/threat-model quick web". Caller selected quick depth and web architecture.

G1 — Unknown: whether production (Vercel) sets AUTH_SECRET and ADMIN_PASSWORD. Settled by inspecting deployment env configuration (names only) or the /api/health booleans from an authorized check.
G2 — Unknown: any platform-level rate limiting / bot protection in front of /login server action (Vercel firewall, etc.). Settled by deployment configuration evidence.
G3 — Unknown: framework-provided protections not inspected (Next.js server-action Origin/Host check, default Cache-Control for dynamic route handlers). Settled by framework documentation for 15.5.29 or an authorized response-header observation.
G4 — Unknown: rendering of customer-controlled fields in UI components not fully read (client.tsx, transactions.tsx, ui.tsx, pages). Settled by full read.
G5 — Unknown: transport security on app→Turso link (libsql:// URL scheme implies TLS per vendor, not observed).

Inspection coverage: Discovery via `git ls-files` at 889e343 (59 tracked files) plus top-level directory listing. Bounded, security-relevant reads. node_modules excluded. Working tree not checked (LFS filters).
Files inspected (full read, this run, rev 889e343 on-disk): README.md, .env.example, .gitignore, next.config.mjs, package.json, src/middleware.ts, src/lib/auth.ts, src/lib/session.ts, src/lib/backup.ts, src/app/actions.ts, src/app/api/backup/route.ts, src/app/api/health/route.ts, src/app/api/ping/route.ts, src/app/api/import-template/route.ts, src/app/api/export/[type]/route.ts, src/app/login/page.tsx, src/app/layout.tsx, src/app/(app)/layout.tsx, src/app/page.tsx, src/app/manifest.ts, src/db/index.ts, src/lib/queries.ts, src/components/idle.tsx, scripts/backup.ts.
Files partially inspected: src/lib/importer.ts (lines 1-60 of 182), src/lib/subscription.ts (lines 80-101 plus grep of function signatures/template strings; 750 lines), src/lib/finance.ts (grep of template strings only; 156 lines), package-lock.json (grep for next entry only), src/** (Grep for HTML-sink patterns only).
Files or areas not inspected: src/app/(app)/*/page.tsx (10 pages; context budget), src/components/{client,nav,report-filter,slots,transactions,ui}.tsx and ui/*, src/lib/{period,time,filter,utils}.ts, tests/*, tailwind/postcss/tsconfig/vitest configs, public/* (binary icons). Exclusions: node_modules (vendor tree), .env (secret), Git object storage.
Unmapped trust boundaries: (U1) Vercel edge/CDN between internet and app functions — suspected shared cache layer for /api/backup and /api/export responses; no config observed; settle with response headers / Vercel config. (U2) app→Turso network link — transport properties not observed.
Redactions: [REDACTED:default-password] — documented default admin password literal in README.md:35, .env.example:5, src/db/index.ts:327. [REDACTED:fallback-signing-secret] — hard-coded fallback JWT signing string in src/lib/session.ts:12. No other secrets encountered; .env not opened.

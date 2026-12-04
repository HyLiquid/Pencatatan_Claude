# Quick web threat model: Claude Sharing Management System

> **This is a quick analysis, not the six-stage deep process.** No deep challenge pass ran. No registered method (STRIDE per element, PASTA, LINDDUN…) ran; STRIDE-style questions were used only as coverage lenses. Nothing was built, run, tested or fetched over the network. All verification below is **not_run**. No risk rubric was supplied, so every risk is **unrated**. No privacy or regulatory analysis was requested.

Machine-readable model: [`quick-report.json`](quick-report.json) (status `partial`). Evidence bundle: [`SYSTEM_UNDER_REVIEW.md`](SYSTEM_UNDER_REVIEW.md).

## Inspection coverage

- **Read in this run (commit 889e343, on disk):** 24 files in full. These cover login/session (`session.ts`, `auth.ts`, `middleware.ts`), all server actions (`actions.ts`), all API routes, the DB module and schema, `queries.ts`, the idle-logout component, the root and app layouts, README, `.env.example`, `.gitignore`, `package.json` and `next.config.mjs`.
- **Partial:** `importer.ts` (lines 1–60 of 182), `subscription.ts` (the audit logger plus a grep), `finance.ts` (grep only), `package-lock.json` (Next.js entry only), and a pattern search of `src/**` for raw-HTML sinks.
- **Not read:** the 10 app pages, UI components (`client`, `transactions`, `ui`, `slots`, `nav`, `report-filter`), the remaining small lib helpers and tests, all because of the context budget. **Excluded:** `node_modules`, `.env` (secret, never opened).
- **Working tree not checked:** Git LFS clean/process filters are configured, so `git status` was skipped under the runbook rule.
- **Unmapped boundaries:** the Vercel edge/CDN layer, which may cache private downloads (G-EDGE), and the transport on the app-to-Turso link (G-DBLINK).

## Scope and assumptions

The scope is the single-owner Next.js 15 dashboard, deployed per the README on Vercel with Turso. It covers login, the stateless JWT session, the middleware gate, server actions, `/api/{health,ping,backup,export,import-template}`, CSV/XLSX exports, the JSON backup and CSV import.

Assumptions: the deployment is public, only one owner account exists, and the code on disk matches 889e343.

The system has a single role. Every signed-in user has full authority, `requireUser()` checks only the JWT signature, and there are no tenants. Object-level authorization therefore doesn't apply. The main question is how someone gets owner authority, or reaches the data without it.

## Most consequential scenarios

| ID | Scenario | Type / confidence | Key condition |
|---|---|---|---|
| **T-001** | **Session forgery with a fallback secret.** `session.ts:11-14` signs JWTs with a hard-coded string when `AUTH_SECRET` is unset. The anonymous `/api/health` reports `auth_secret_terisi`, so an attacker can confirm the condition first, then mint a token for any username and get full access to everything, including `/api/backup`. | evidenced weakness / medium | `AUTH_SECRET` unset in production (G-DEPLOYENV) |
| **T-002** | **Online password guessing.** `loginAction` has no attempt counting, delay or lockout, and the minimum password length is 6. | design hypothesis / medium | No platform rate limit (G-RATELIMIT) |
| **T-003** | **Default owner credential.** If `ADMIN_PASSWORD` is unset at first DB init, the owner is seeded with the publicly documented default password (`db/index.ts:321-334`). | evidenced weakness / low | Env unset and password never changed |
| **T-004** | **Anonymous configuration disclosure.** `/api/health` is exempt from auth. It returns which secrets are set, the DB host and raw DB error messages. This is what makes T-001 easy to check. | evidenced weakness / high | Public deployment |
| **T-005** | **Sessions can't be revoked.** Logout only deletes the cookie. A password change doesn't invalidate other tokens. With sliding renewal, a stolen token used once per idle window stays valid indefinitely. | design hypothesis / medium | Token already stolen |
| **T-006** | **Single-layer protection on data routes.** `/api/backup` (a full dump of customers, finance and audit data) and `/api/export` have no check inside the handler. Only middleware protects them, so a matcher change or a middleware bypass would expose all data. | design hypothesis / low | Middleware not applied |
| **T-007** | **Cross-site state change.** GET `/api/backup` has a side effect (an audit row), and the Lax cookie is sent on a top-level cross-site navigation. Protection of POST server actions depends on Next.js's Origin check, which was not inspected. | design hypothesis / low | Framework check absent (G-FRAMEWORK) |
| **T-008** | **Formula injection in CSV exports.** `toCsv` quotes cells but doesn't neutralize a leading `= + - @`, so customer or imported text can run as a spreadsheet formula when the owner opens the export. | design hypothesis / low | Attacker-influenced customer text |

None of these is rated. The proposed decision `DEC-RUBRIC` suggests a likelihood × impact scale for you to approve.

## Protective evidence observed

- An HS256 JWT whose expiry equals the idle window. The cookie is `httpOnly`, `SameSite=Lax`, and `Secure` in production.
- Middleware gates every route except health and the manifest. `requireUser()` runs in the app layout and in every mutating server action, through `run()`.
- Passwords are hashed with bcrypt.
- SQL filter values are passed as bound parameters (`queries.ts`, `actions.ts`).
- The backup excludes the `users` table (password hashes).
- A search found no `dangerouslySetInnerHTML`, `innerHTML` or `eval` in `src`. This is search-only evidence (G-UIREAD).
- No third-party scripts were found; fonts are system fonts.
- CSV import is capped at 2 MB and parsed, not rendered.

## Proposed outcomes (all `proposed`, architectural only)

1. **TR-001 Fail closed on a missing signing secret.** In production, refuse to start, or to issue or accept sessions, without a strong `AUTH_SECRET`. This is the highest-leverage fix and closes T-001.
2. **TR-002 Reduce `/api/health` to a liveness signal.** Move configuration flags and error text behind auth or into logs.
3. **TR-003 Throttle failed logins and stop seeding a known default password in production.** Force a password change on first login instead, and consider a stronger password minimum or 2FA.
4. **TR-004 Make sessions revocable.** Add a per-user token version or a server session table, checked on each request, so logout and password change invalidate outstanding tokens. Consider an absolute maximum session lifetime.
5. **TR-005 Re-check the session inside each private API handler.** Alternatively, move exports into server actions that already call `requireUser()`.
6. **TR-006 Keep GET free of side effects, and confirm the framework's Origin check covers server actions.**
7. **TR-007 Neutralize formula-trigger prefixes in CSV cells, and write XLSX cells as strings.**
8. **TR-008 Mark backup and export responses non-storable for shared caches.**

No secure-coding pack was supplied, so framework-specific settings are not prescribed (G-PACK).

## Next verification (designed, `not_run`)

V-001 to V-008 in the JSON each have prerequisites and separate pass, fail and inconclusive criteria. Key ones:

- **V-001:** on caller-authorized staging without `AUTH_SECRET`, try `/dashboard` with a token signed with the fallback string.
- **V-004:** replay a copied cookie after logout or a password change in another session.
- **V-008:** request `/api/backup` as a synthetic owner, then as a signed-out client through the production edge, and record `Cache-Control`, `Vary` and cache-hit headers.

Each result applies only to the route and environment tested.

## Analysis limits and open gaps

- **G-DEPLOYENV:** production env values unknown. This decides T-001 and T-003.
- **G-RATELIMIT:** platform throttling unknown.
- **G-FRAMEWORK:** the Next.js server-action Origin check and default cache headers were not inspected.
- **G-EDGE:** the edge cache is unmapped.
- **G-DBLINK:** transport and token scope for Turso are unknown.
- **G-UIREAD:** UI components not fully read.
- **G-PACK:** no secure-coding pack.
- **G-WORKTREE:** working tree not checked.

Not assessed: denial of service and quota abuse, the business-rule logic in `subscription.ts`, dependency vulnerabilities, and privacy/regulatory obligations for the customer phone numbers and names held. The record counts above describe how much was modeled. They do not certify security.

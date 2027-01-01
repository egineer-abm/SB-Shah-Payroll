# Implementation Progress

Last updated: 2026-12-27.
Source: `specs/00-overview.md` phases, `specs/03-employees-payroll.md` payroll phases, `.agents/tasks/PLAN.md`.
Legend: `[x]` done, `[-]` in progress / partial verification, `[ ]` not started.

## Summary

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Discovery, open decisions, spec approval | `[x]` Specs written; stack change approved 2026-12-26 (HTML/CSS/JS + Supabase, employee registration first) |
| 1 | Foundation: auth, RBAC, RLS (payroll app) | `[x]` Applied to live Supabase (`0001`-`0004` on 2026-12-27); `0005` needs one run in SQL Editor |
| 2 | Daily Expense, receipts, cash ledger | `[ ]` Not part of this build (cash ledger tables/helper exist for payroll advances and payments) |
| 3 | Employee management and payroll | `[x]` Code complete for MVP; signed-in live verification pending |
| 4 | Materials, fuel and vehicles | `[ ]` Spec only |
| 5 | Reporting and dashboard | `[-]` Dashboard + nine payroll reports (CSV) implemented; Excel/PDF, bulk ZIP, global search pending |
| 6 | QA and production | `[-]` Helper tests, SQL parse, static serve and browser auth screens checked; live DB tests and deployment pending |

## What is implemented

- **Stack:** static HTML/CSS/JS SPA (`index.html`, `css/`, `js/`) with Supabase PostgreSQL/Auth/RLS. No build step, no framework.
- **Auth and access:** sign up, sign in, sign out, forgot-password reset email and set-new-password screen, config setup screen, first-admin claim (`bootstrap_first_admin` only when no roles exist), role assignment by Super Admin, permission-guarded nav/routes, no-access screen.
- **Employees first:** register/list/search/filter employees with basic and gross salary in one step, profile, edit, status change, permanent delete with all linked records, restricted identity and bank tables, salary revisions with effective dates and component snapshots, history timeline.
- **Advances:** create/void, cash account posting, allocation to payroll, direct repayment, advance detail, max allocatable and outstanding logic.
- **Payroll:** one-shot **Run payroll** for a month (create, calculate, deduct open advances, pay all salaries from the chosen account, mark the run paid). There are no payroll stages in the UI (no calculate, finalize, pay, close or reopen controls). The run page is view-only with Delete run, which removes the run and all linked records so the month can be run again.
- **Payments:** payments are created by Run payroll. The Payments page lists them with filters and CSV export; to correct a payment, delete the run and run payroll again.
- **Payslips:** printable versioned salary slips, supersede on regenerate, draft watermark.
- **Reports:** payroll register, payroll cost summary (department/site), unpaid salary, statutory deductions, outstanding advances, salary payments register, cash account statement, salary revision history, employee directory; CSV export.
- **Settings:** company details, salary components, users and roles, payment methods.
- **Backend:** 11 migrations; RLS on all tables; SELECT-only grants; RPC-only writes; split sensitive tables; request keys for advance/payment/finalize; no audit log. Super Admin has every permission; CEO has every permission except user management; HR Officer and Accounts Officer can run the full payroll cycle alone; Manager and Viewer have read defaults.

## Verification log (2026-12-26)

- `npm test`: 17 pass, 0 fail (`tests/format.test.mjs`, `tests/validation.test.mjs`).
- `python scripts/check-sql.py`: all 4 migrations parse OK with pglast. Not executed against a database.
- `node --check` each file in `js/`: pass.
- `node server.mjs`: HTTP 200 at `http://127.0.0.1:8080`.
- agent-browser (Chrome): secure-setup screen shown with blank `js/config.js`; with temporary dummy config, sign-in and create-account screens render; sign-in/sign-up toggle works; 18 JS modules import without errors. Dummy config removed and placeholder restored.
- Hallmark sloplint on `index.html` + CSS: 0 FAIL, 2 WARN, 76 REFLEX.
- 2026-12-27: live project `dqkcmtgtcugmruxpbifr` created by the user. `0001`-`0004` applied (all RPCs exist; anon denied on tables/RPCs). `js/config.js` filled; sign-in screen loads in Chrome with no console errors. Login, RLS, RPC behavior and payroll math end to end are still not checked with a signed-in account.
- 2026-12-27: added `0005_full_access_and_fixes.sql` (Super Admin full access, Manager/Viewer defaults, reopen supersedes slips), five new reports, void payment on the Payments page, register-then-salary redirect. `npm test` 17/17, SQL parse 5/5 OK, `node --check` OK. `0005` not yet run on the live project.
- 2026-12-27: UI restyled to the SB Shah brand in `design.md`: navy, azure and gold palette, Cinzel / Inter / JetBrains Mono, gradient sidebar, overview hero and gold seams, coloured summary bars, tinted status badges, light and dark themes with a top bar toggle. Copy cleanup removed middle-dot meta strings and arrow-linked crumbs. Hallmark sloplint: 0 FAIL, 0 WARN, 2 WAIVED (gold seams). Chrome check of sign-in (light, dark, mobile) and a local signed-in style preview; no console errors. Live signed-in screens still not checked.
- 2026-12-27: Full Hallmark redesign of the app UI. Moved to a quiet-ledger system: matte navy sidebar with a bright azure current item, porcelain canvas, compact ledger tables, a statement-style dashboard hero with gold figure, solid navy primary actions (cyan in dark), tinted status badges, Inter page titles, Cinzel reserved for brand and sign-in display, and small colour ticks on summary figures. Removed thick gold seams and gradient primary buttons. Added a theme toggle on the sign-in screen, fixed the desktop menu button showing, removed truncation in the seven-column summary strip, and made mobile detail panels fit the screen. Hallmark sloplint: 0 FAIL, 0 REFLEX, 0 WARN. `node --check` passed. Chrome checks: sign-in light, dark and mobile; local style preview of dashboard and payroll worksheet at 1440 and 390 in both themes, no console errors. Live signed-in pages are still not checked.
- 2026-12-27: Solid card pass. Panels, summary strips, tables, filter bars and the active tab now carry a crisp card border and a tight card shadow. Table heads and tab wells use the stronger `paper-3` band. Summary values are larger. Dark surfaces are lifted slightly (graphite cards `#111624`, stronger rules). Panel heads use solid navy. `dialog` cards keep their elevation without nested shadows. Hallmark sloplint: 0 FAIL, 0 REFLEX, 0 WARN. `npm test` 17/17. Chrome preview of dashboard, table, form and filters at 1440 light/dark and 390 dark (system fallback font because Google Fonts was unreachable).
- 2026-12-27: Dark-mode and card polish. Changed the dark palette from all-blue to ink and graphite, with brand navy at the top, graphite cards, silver text, and gold/cyan accents. Unified the dashboard hero into one ink-navy statement card with four stat cells. Removed coloured ticks and extra shadows from cards; summary strips now carry one thin cyan-to-gold keyline. Card radius is 14px from `design.md`. Sidebar and sign-in brand panel use ink-to-navy. Buttons scale on press and hover effects only run for fine pointers. Hallmark sloplint: 0 FAIL, 0 REFLEX, 0 WARN. Contrast audit: 0 findings on light/dark previews and sign-in. At 390px there is no page overflow. Chrome previews: dashboard and payroll at 1440 light/dark and 390 dark; sign-in at 1440 dark. `npm test` 17/17. Live signed-in pages still not checked.

## Remaining before production

- [x] Create Supabase project, run migrations `0001` to `0004`, set `js/config.js`, claim first admin.
- [ ] Run `0005_full_access_and_fixes.sql`, `0006_delete_employee.sql`, `0007_simple_payroll_and_delete_period.sql`, `0008_edit_salary_revision.sql`, `0009_auto_advance_and_pay_all.sql`, `0010_remove_audit_log.sql` and `0011_simple_run_payroll.sql` in the live project and reload the Admin account.
- [ ] Create other users and assign HR/CEO/Accounts roles.
- [ ] Run tracer bullet in `specs/payroll/09-test-plan.md` and acceptance criteria PA-01 to PA-12.
- [ ] Add live RLS tests per role/table, sensitive-data tests, and concurrency/idempotency tests against Postgres.
- [ ] Fix any live issues and add regression tests.
- [ ] Optional backlog: attachments/Storage, XLSX/PDF reports, bulk payments sheet, ZIP payslips, global search, configurable numbering, daily expense/material/fuel modules.
- [ ] Deployment (static host + Supabase), backups, UAT sign-off.

## Known limits

- Salary item totals are calculated on the server; UI helpers mirror them only for salary preview.
- Payroll has no approval step and no stages. **Run payroll** does the whole month in one action. Period numbers use fixed code prefixes.
- No out-of-order period block override.
- Payslips print via browser; no downloadable PDF file.
- No file uploads (photo/documents/proof).
- Parent git repo holds unrelated changes; this folder has no commits. Create a branch/commit only after confirming repo layout.

## Notes

- Specs reconciled to the HTML/CSS/JS + Supabase implementation via implementation notes; see `specs/payroll/01` to `09`, `README.md`, `supabase/README.md`, `.specify/`.
- Implementation uses documented defaults for open business decisions OD-01, OD-13 to OD-22.

# OlibKet — Toza ko‘cha. Aniq xizmat.

Waste collection coordination MVP (households, dispatchers, drivers). UI in Uzbek Latin.

## Demo access and staff sign-in

- The landing page offers five demo roles (Aholi, Haydovchi, AI dispetcher, Biznes, Administrator). Choosing one creates a throwaway account inside its own 12-hour synthetic organisation — no email or password. All rows are marked DEMO and are invisible to other visitors; expired environments are deleted.
- Real accounts sign in under “Xodimlar uchun kirish” (`/kirish`). The old shared demo accounts stay retired; `/api/public/demo-setup` still returns 410.
- Every table is scoped by `organization_id`; backend functions run under a role that row-level security applies to, so one organisation cannot read or change another's records.
- Demo billing remains read-only. Telegram, SMS, payments, E-IMZO, live GPS and road routing are not connected.

## Added on 15 Dec 2026

- “AQILLI REJALASHTIRISH”: a proposed plan for all eligible streets with household-level splitting of streets heavier than one usable vehicle load; saved as drafts and scheduled only after a dispatcher approves. Distances are straight-line estimates.
- Breakdown without a fitting replacement: unserved households are released for replanning; recorded collections stay.
- OlibKet Biznes: business registration, contract applications, staff review to draft / awaiting signature / active (signing is recorded, not performed).
- Not yet built: special waste orders, contract PDFs, tariff tables, mahalla hierarchy, maintenance history, repeated-trip analysis, automation modes, offline queue, staff invitations.

## Feature status
**Working:** sign-in with roles, row-level security, waste requests (duplicate-protected, withdrawable), realtime street demand (70% threshold, distinct households), rule-based recommendations, route scheduling with validation/idempotency, in-app notifications, driver outcomes, vehicle breakdown + rescheduling, route completion with carry-forward, household confirm/dispute, 72h no-response expiry (applied on dashboard load), dispute management, audit log, operational reports, map (OpenStreetMap) with list fallback.
**Simulated:** historical demo billing records (read-only, no real money), demo controls (reset, house-7 signal, 72h shift, overdue case).
New simulated payments are disabled, including direct calls; demo reset preserves billing history and balances.
**Requires external integration:** Telegram delivery (not configured — shows “Telegram ulanmagan”), real payment gateway, official billing.

## Enhanced demonstration
1. Open the dispatcher view and confirm **Demo holatini tiklash** to restore only synthetic activity.
2. Street A starts at 6/10; sign in as house 7 and submit a waste request to reach 7/10.
3. Street B has an overdue commitment and takes priority. Street C is an optional proximity suggestion, not a verified road route.
4. Schedule A and optionally C, then sign in as the assigned driver, start the route and record collection for house 7.
5. Return to house 7 and explicitly confirm collection. The driver statement and household confirmation remain separate.
6. Explore service tickets, today's execution, operational setup/CSV preview, and filtered reports with separate collection, ticket and request exports.

Enhancements use additive migrations 0002–0006: preparation settings and three-street demo data, independent service tickets, operational setup/import validation, route-household history snapshots, demo safeguards and dispatcher report dimensions. Real records are not reset.

## Verification
28 automated tests passed across demand, status, report filtering, CSV safety/import and routing. Browser checks passed for role sign-ins, reset, request persistence, A's 7/10 signal, B-first priority, C suggestion, A+C scheduling, household schedule update, driver collection, separate household confirmation, filtered map, report/setup rendering and simulated billing labels.

The complete 22-scenario acceptance matrix was not executed. Breakdown/rescheduling, missed-service ticket transitions, import persistence, retry authorization and all notification variants still need dedicated end-to-end acceptance checks. Demo walkthrough/expiry remain explicitly simulated; historical payments are read-only; Telegram, real payments and official billing remain unconnected.

## Onboarding and isolation gaps (not implemented)
- Single service organization: there is no organization table yet, so dispatchers see all records. Multi-organization isolation needs a reviewed backfill before records are assigned to organizations.
- No secure household-account linking, staff invitations or access-revocation UI. Roles are granted only by database administrators.
- Retired public demo accounts cannot access application records. Private accounts need explicit roles and household membership; demo controls only touch `is_demo` records.

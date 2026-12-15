# OlibKet — Toza ko‘cha. Aniq xizmat.

Waste collection coordination MVP (households, dispatchers, drivers). UI in Uzbek Latin.

## Private access and synthetic demonstrations
Public demo sign-in is retired. The previously exposed accounts have rotated credentials and revoked refresh sessions; application authorization also denies their old access tokens. Use individually provisioned private accounts with explicitly assigned roles and household membership. Existing synthetic operational records are retained.

`POST /api/public/demo-setup` is disabled and returns 410; it cannot create users or assign roles.
Guided demo: `/yoriqnoma`.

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

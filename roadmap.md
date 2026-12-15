# OlibKet corrective fixes (round 3)
## Selected security fixes
- [x] Restrict global confirmation expiry to dispatchers; remove household-triggered expiration
- [x] Require current driver membership for route-household and service-ticket reads
- [x] Verify household loading, household/driver expiration denial, retained reads, 89 tests, and independent review
- [x] Remove public credentials and demo sign-in; rotate all twelve passwords and revoke refresh sessions
- [x] Deny retired accounts' old access tokens without deleting operational records or role/membership history
- [x] Disable simulated payment credits and preserve historical billing during demo resets
- [x] Verify all twelve retired-session denials, direct payment denial, private sign-in form, mocked historical receipts, and 93 tests
- [x] Address independent review's street-demand bypass with the same retired-account guard; verify deployed helper checks

## Agent integrations
- [x] Live OAuth role audit: temporary household, driver, dispatcher; unrelated-record isolation, role removal, input validation and non-OAuth rejection
- [x] Membership removal, dispatcher revocation, seven permanent MCP boundary tests and verified synthetic-test cleanup; no permission leaks found
- [x] Managed OAuth activation, protected read-only MCP tools and consent/login return flow
- [x] Browser-local dispatcher summary tool with fail-open telemetry
- [x] 79 tests; real OAuth approve/deny and token exchange, dispatcher reads, household restrictions, ordinary session rejection, invalid/already-approved consent, emulated browser tool cleanup verified (canonical-domain browser proxy)
- [ ] Republish to make the new integration available to external clients (owner action)

- [x] P1 Shared delay definitions, consistent cards
- [x] P2 Separate stop execution states from household response
- [x] P3 Request ↔ route stop linking, honest household card
- [x] P4 Lifecycle + timeliness, contextual street actions
- [x] P5 Driver/vehicle start conflicts server-side
- [x] P6 Dispatcher tabs, attention list, route numbers, search/sort/pagination
- [x] P7 Driver active-stop UI, corrections, unsent-retry
- [x] P8 Household screen order, address card, complaint auto-context
- [x] P9 Map labels / show all / side details
- [x] P10 Authorization boundaries checked; onboarding gaps documented in README

Open (needs decisions/integrations): organization (multi-tenant) isolation, staff invitations, household account linking, access revocation, Telegram/SMS, real billing, durable offline queue.

## Round 4 (customer simplification)
- [x] Simplified household home, bottom-sheet amount, short complaint form, notifications page
- [x] Bugungi reyslar with filters; separate status badges
- [x] Add street to existing route (server-checked)
- [x] Map pixel clustering, same-spot list, natural house sorting
- [x] Single dispatcher navigation
- [ ] End-to-end save of street addition and full connected sequence on isolated test data (not run, to avoid changing shared demo records)

## Round 5 (dispatcher and driver simplification)
- [x] Dispatcher home: 4 summary cards, "Hozir bajarish kerak", "Bugungi reyslar" (with Bajarilgan), detailed stats behind "Batafsil statistika"
- [x] Single dispatcher navigation with "Boshqa"; reports/settings open directly
- [x] Compact street table + detail drawer; default hides only streets with no work
- [x] Unified "Murojaatlar" workspace
- [x] Driver: short empty state, route card with "Boshlash", focused "Keyingi uy", visible "Muammo", secondary details collapsed
- [ ] Browser run of active-route driver flow, attention items and saves on isolated test data (current demo has no open work; not reset without permission)

## OlibKet 2.0
- [x] P0 core: numeric fleet capacities, estimates, hard scheduling validation
- [x] P0 core: persistent capacity-aware Copilot recommendations and supervised approval
- [x] P0 core: breakdown incidents, remaining stops and approved replacement
- [x] P0 core: persistent efficiency calculations, interview evidence and pilot records
- [x] P0 core: authorized conversational assistant with deterministic fallback
- [x] P0 core: isolated four-street synthetic scenario; tests and connected verification
- [ ] Remaining P0 breadth: household-level splitting of oversized streets, measured load calibration, complete repair/pilot editing and approval workflows; no claim of full P0 completion
- [ ] P1: geographic hierarchy, special orders, business/contracts/PDFs, versioned tariffs (after P0 verification)
- [ ] P2: external integrations and multi-company production onboarding

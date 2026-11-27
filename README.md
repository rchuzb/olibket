# OlibKet — Toza ko‘cha. Aniq xizmat.

Waste collection coordination MVP (households, dispatchers, drivers). UI in Uzbek Latin.

## Demo access (synthetic data only)
Password for all: `OlibKet-demo-2026`
- Dispatcher: dispetcher@olibket.demo
- Driver: haydovchi@olibket.demo
- Households: uy1@olibket.demo … uy10@olibket.demo (house 7 triggers the threshold live)

Accounts are created once by `POST /api/public/demo-setup`, which refuses to run after a dispatcher exists.
Guided demo: `/yoriqnoma`.

## Feature status
**Working:** sign-in with roles, row-level security, waste requests (duplicate-protected, withdrawable), realtime street demand (70% threshold, distinct households), rule-based recommendations, route scheduling with validation/idempotency, in-app notifications, driver outcomes, vehicle breakdown + rescheduling, route completion with carry-forward, household confirm/dispute, 72h no-response expiry (applied on dashboard load), dispute management, audit log, operational reports, map (OpenStreetMap) with list fallback.
**Simulated:** demo billing and payments (no real money), demo controls (reset, house-7 signal, 72h shift, overdue case).
**Requires external integration:** Telegram delivery (not configured — shows “Telegram ulanmagan”), real payment gateway, official billing.

# OlibKet — Toza ko‘cha. Aniq xizmat.

Waste collection coordination for households, drivers, dispatchers and business customers. Interface in Uzbek Latin; times in Asia/Tashkent.

## Access

- **Demo:** the landing page offers five roles (Aholi, Haydovchi, AI dispetcher, Biznes, Administrator). Choosing one creates a throwaway account inside its own 12-hour synthetic organisation — no email or password. Every row is marked DEMO and is invisible to other visitors; expired environments are deleted.
- **Staff:** real accounts sign in under “Xodimlar uchun kirish” (`/kirish`). The old shared demo accounts stay retired; `/api/public/demo-setup` returns 410.
- **Isolation:** every table carries `organization_id` with a restrictive row-level-security policy, and backend functions run under a role that the same policies apply to, so one organisation cannot read or change another's records. Uploaded files live in a private bucket under the organisation's folder.

## What works

- Household waste signals, street demand (70% threshold), dispatcher scheduling, driver execution, household confirmation and disputes, service tickets, audit log, operational reports, map.
- **AQILLI REJALASHTIRISH:** a whole-day plan that splits a street heavier than one usable vehicle load into household groups. Nothing is scheduled until a dispatcher approves. The older single-trip builder groups whole streets only and hands oversized streets to the daily plan instead of refusing them.
- **Breakdowns:** approved replacement vehicle, or release of unserved households for replanning; recorded collections stay.
- **Business customers:** registration, contract applications, staff review to draft / awaiting signature / active. Signing is recorded, not performed.
- **Contract PDF:** Uzbek-language contract file generated in the browser from the business account and application. Anything not yet active is labelled “SHARTNOMA LOYIHASI — IMZOLANMAGAN” on every page. The text is a draft, not legal advice.
- **Special waste orders** (construction and bulky): households and businesses order with photos, quantity, address and phone; staff quote; the customer accepts or declines; staff assign a vehicle that supports the waste type, is not broken and has enough safe capacity; the driver starts and completes with the real weight; every step is tracked.
- **Regional tariffs:** stored per organisation with region, unit, decision number and date, effective dates and source document. Every organisation starts with the Jizzakh Regional Council decision VII-29-144-3-0-K/26 of 15 May 2026, effective 15 May 2026, excluding VAT: households 8,500 UZS/person/month; legal entities 140,000 UZS/tonne; sanitation company delivery 304,000 UZS/tonne; landfill 34,800 UZS/tonne. The values and the effective date were supplied by the project owner; no copy of the decision has been uploaded.
- **Mahallas:** structured mahalla records; one vehicle can be assigned to several mahallas.
- **Repeated trips:** dispatchers record why a street was visited again. Capacity, mandatory-deadline, breakdown, special-order and blocked-access trips are necessary; missed households, late requests, planning errors and waste not put out are potentially avoidable. The totals can be sent to the economic calculator.
- **AI assistant:** the language model only chooses which of seven read-only tools to run (route plan, vehicle availability, breakdowns, savings and repeated trips, deadlines, special orders, business contracts). All figures are computed from rows the signed-in dispatcher may read, and operational changes are offered as a link to the screen where a person approves them. Without the model, a keyword fallback picks the tools.
- **Agent access (MCP):** read-only tools behind OAuth, scoped to the caller's permissions.

## Simulated or not connected

- Demo streets, households, vehicles and the sample business are synthetic. Demo billing history is read-only; no money moves.
- Not connected: Telegram, SMS, online payments, E-IMZO, live GPS, road-network routing (distances are straight-line estimates).

## Known limits

- The daily plan does not yet use vehicle-to-mahalla assignments as a constraint, and does not schedule special orders or business pickups.
- Special order assignment checks clashes with scheduled trips and other special orders at the chosen start time only; it does not reserve a duration.
- Later trips already scheduled on a broken vehicle are reassigned one by one; there is no downtime report.
- Repeated trips are recorded by dispatchers, not detected automatically. Economic figures come from values people enter.
- No staff invitations, organisation onboarding screen, household-account linking, maintenance history, automation modes or offline queue. Roles for real accounts are granted in the database.
- Demo visitors can upload photos; files of expired demo environments are not removed automatically.

## Checks

- `bunx vitest run` — rule tests for demand, timeliness, planning, organisation isolation, business rules, contract drafts, tariffs, vehicle compatibility, repeated trips and assistant tools.
- Browser walkthroughs run against isolated demo environments; see `roadmap.md` for what was exercised.

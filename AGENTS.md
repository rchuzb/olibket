<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- All mutations go through SECURITY DEFINER Postgres functions (rpc); tables grant only SELECT to authenticated. Why: server-side validation of transitions and permissions in one place.
- Roles live in public.user_roles (household/driver/dispatcher), checked with has_role(). Why: avoid privilege escalation.
- Recommendation and status rules live in src/lib/demand.ts and StatusBadge deriveStatus, with tests in src/test. Why: transparent, testable rules.
- Demo controls only touch streets.is_demo records. Why: never manipulate real data.
- Global confirmation expiry requires the current dispatcher role; household reads never invoke it. Why: residents cannot close other households' requests.
- Route-household and service-ticket driver reads require current driver membership and route assignment. Why: historical assignment must not preserve removed staff access.
- Retired public demo identities are denied through shared role/membership checks, restrictive read policies, and mutation triggers. Why: password rotation alone does not invalidate old access tokens.
- Demo billing is read-only; demo_pay is denied and demo_reset preserves balances and transaction history. Why: simulations cannot manufacture credits or erase settled history.

- Snapshot route households on route-street insertion; use operational_dataset for execution/report reads. Why: preserve denominators and share one authorized data source.
- Model missed-service tickets independently and mirror collection disputes without altering original statements. Why: complaints can precede any collection attempt.
- Parse household CSV with Papa Parse and validate again in atomic import RPCs. Why: quoted CSV, duplicates, retries and permissions need consistent enforcement.
- Use CSS-token DOM map markers and geographic street grouping; popups render React nodes. Why: avoid injected HTML and misleading road-route claims.
- Route delay/overdue/completed-late and stop execution states come only from src/lib/timeliness.ts (tested); dispatcher_summary mirrors the same SQL definitions. Why: cards and lists must never disagree.
- New requests auto-link only to an unresolved route whose stop for that household has no collection event; otherwise dispatchers use assign_open_requests. Why: never attach new requests to already-serviced stops.
- start_route serializes per driver and vehicle with advisory locks and refuses broken vehicles or a second in-progress route. Why: concurrent starts must not create conflicts.
- Driver corrections go through correct_collection/review_correction into collection_corrections, keeping original values; answered events need dispatcher review. Why: confirmed history is never silently rewritten.
- Show routes as routeNo(route_number) ("Reys №001"); UUIDs only in technical details. Why: human-readable identifiers.
- Adding a street to an existing route goes only through add_street_to_route (scheduled, not yet expired routes; no duplicates); client eligibility mirrors it in addStreetEligibility. Why: never silently change a started or expired promise.
- "Bugungi reyslar" membership comes from todayRouteBucket in src/lib/timeliness.ts. Why: dashboard counts and lists must share one definition.
- Household home shows only next collection, one primary action and help; everything else sits in collapsed sections, with no IDs or thresholds. Why: customers must understand the screen at a glance.
- Dispatcher "Murojaatlar" list and count come only from buildCases/openComplaintCount in src/lib/cases.ts (tested); a dispute mirrored into a ticket is shown and counted once, as the ticket. Why: one issue must never be counted twice.
- Dispatcher navigation lives only in AppShell's DispatcherNav, with AI as the default dispatcher destination and the existing operational sections retained; old report/settings links redirect to their real pages. Why: one navigation system with a central Copilot and backward-compatible links.
- "Bugungi reyslar" summary (done/total, earlier carried-over late routes) comes from todaySummary in src/lib/timeliness.ts. Why: card and list share one definition.
- Copilot grouping and economic formulas live in src/lib/copilot.ts; SQL RPCs recompute approval inputs and deferred triggers enforce configured capacity on legacy scheduling too. Why: recommendations cannot bypass operational constraints or trust cached client estimates.
- Conversational AI runs only in an authenticated server function and classifies intent; deterministic answers use the authorized operational dataset. Why: language understanding must not invent quantities or execute unapproved operations.
- Capacity ledgers retain the original collection vehicle and reconcile corrections relative to unloading history; loaded routes require explicit unloading before completion. Why: replacements and corrections must not leave phantom or untracked payloads.
- New pilot scenarios are additive synthetic rows, and demo reset handles their dependent history without touching real records. Why: existing demos and production data remain intact.
- Remote MCP uses managed OAuth with client-claim verification and caller-scoped reads in src/lib/mcp; keep transport routes SDK-generated. Why: assistants cannot bypass account permissions or silently mutate operations.
- Consent uses the staff sign-in page (/kirish) with a canonical local next path; browser tools stay on their owning screens with static-name telemetry. Why: authorization survives login and page-local tools cannot outlive visible permissions.
- Sitemap URLs derive from required staticData.sitemap route decisions; exclude account and operational pages and omit invented lastmod dates. Why: only public content belongs in search discovery.
- Every table carries organization_id (default current_org()) with a RESTRICTIVE org policy; SECURITY DEFINER functions are owned by olib_definer (RLS applies inside them) — end each migration that defines one with SELECT public._reown_definers(). Why: one tenant boundary for reads and RPCs.
- Policy helpers and provisioning functions stay postgres-owned (list in _reown_definers). Why: they must bypass RLS without recursion.
- Public demo = server function creating a throwaway user in a 12-hour synthetic organisation; demo role choice is display-only (src/lib/demo.ts). Why: no shared credentials, no real data.
- Day planning lives in planDay (src/lib/copilot.ts, tested); save_daily_plan/_trip_check recompute weight, capacity, duplicates and overlaps. Why: client plans are proposals only.
- Trips are household sets (route_households); completion and replanning read them, not whole streets. Why: split streets.

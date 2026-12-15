# MCP permission audit

## Rule

An assistant may read only what its connected account currently permits. Household accounts must not read unrelated households; drivers must not read unrelated routes; only dispatchers may read organization-wide operational counts. Removing permissions must affect an existing OAuth connection without reissuing its token. Agents must not mutate operations.

## Live checks

Checked the current local app at `/mcp` against the real Lovable Cloud authorization server and database. A temporary private account completed browser consent and a real authorization-code exchange with PKCE. The same verified OAuth token was then tested under separate, sequential household, driver, removed-role, dispatcher, and unlinked-household states. No pre-existing identity was reactivated.

| State | Routes and requests | Dispatcher summary |
| --- | --- | --- |
| Household with membership | Exactly its synthetic route/request; unrelated records excluded | Denied |
| Driver, no household membership | Exactly its assigned synthetic route/request; unrelated records excluded | Denied |
| Driver role removed | Empty, using the same token | Denied |
| Dispatcher, no household membership | Both synthetic fixtures and existing permitted records | Allowed |
| Dispatcher removed; household without membership | Empty, using the same token | Denied |

Every state also checked list bounds and pagination, foreign-record cursors, invalid UUID rejection, undeclared caller-identity rejection, absence of scheduling tools, and rejection of anonymous, invalid, and ordinary non-OAuth session credentials. No permission leaks were found.

## Related entry points reviewed

| Entry point | Evidence and outcome |
| --- | --- |
| SDK-generated `/mcp` and OAuth metadata | Source read; transport exercised. OAuth client-claim verification retained; metadata contains no operational records. |
| MCP entry and shared client factory | Source read; live checks and permanent tests. Clients carry each verified caller's bearer and have no anonymous or privileged fallback. |
| Route and request tools | Source read and live checks. Bounded caller-scoped reads, restricted projections, validated cursors, no mutations. |
| Dispatcher summary tool and `dispatcher_summary` / `_require` | Source and live database definitions read; all role states exercised. Current dispatcher role required inside the function. |
| Route/request read policies | Live policies and helper definitions read; role matrix exercised. `has_role`, `is_household_member`, `household_sees_route`, `driver_sees_household`, and restrictive retired-account checks enforce existing scope. |
| Consent, password sign-in return flow, canonical return-path helper | Source read; real browser consent and code exchange exercised using restored temporary-account session. Password typing was not retested. |
| Browser-local `read_dispatcher_screen` | Source read with `AppShell`, `useMe`, `useCopilot`, telemetry and `ai_dispatch_dataset`. Registration belongs to dispatcher content; data RPC requires dispatcher role. No browser-local runtime test in this audit. |
| Background work | No agent background job is defined by the reviewed MCP entry or tools; handlers are synchronous bounded reads. |

## Permanent checks and cleanup

Added seven regression tests covering missing bearers, per-call caller forwarding, read limits and cursors, cancellation propagation, dispatcher RPC forwarding, safe failures and no anonymous retry. These are unit tests with mocked data clients; the live role matrix above is the authorization evidence.

Removed only fixtures created for this audit: requests, route snapshots, route-street links, routes, households, streets, vehicle, household membership and temporary roles. Queried the fixture IDs afterwards and confirmed none remain. Existing settled records and permissions were unchanged. The temporary identity expires with the testing session; local OAuth test credentials were deleted.

## Limits

The hosted `/mcp` revision was not tested; this audit does not establish that the current app revision has been published. It is not an organization-isolation audit or an advanced penetration test. No runtime permission changes or authentication-service enablement were needed.
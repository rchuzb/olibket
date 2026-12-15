import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Keep the deployed authorization contract explicit without changing shared data.
const migration = readFileSync("drizzle/migrations/0014_restrict_confirmation_expiry_and_current_driver_reads.sql", "utf8");

describe("Selected security authorization contracts", () => {
  it("requires dispatcher authorization before global expiration", () => {
    const guard = migration.indexOf("PERFORM public._require('dispatcher'::public.app_role)");
    const action = migration.indexOf("RETURN public._expire_confirmations()");
    expect(guard).toBeGreaterThan(-1);
    expect(action).toBeGreaterThan(guard);
    expect(migration).toContain("REVOKE EXECUTE ON FUNCTION public.expire_confirmations() FROM PUBLIC, anon");
    const household = readFileSync("src/routes/uy.tsx", "utf8");
    expect(household).not.toContain('rpc("expire_confirmations")');
  });

  it.each([
    ["planned_read", "route_households"],
    ["ticket_read", "service_tickets"],
  ])("requires a current assigned driver in %s", (policy, table) => {
    const start = migration.indexOf(`ALTER POLICY ${policy} ON public.${table}`);
    expect(start).toBeGreaterThan(-1);
    const body = migration.slice(start).split(";")[0] ?? "";
    expect(body).toContain("public.is_household_member(household_id)");
    expect(body).toContain("public.has_role(auth.uid(), 'dispatcher'::public.app_role)");
    expect(body).toContain("public.has_role(auth.uid(), 'driver'::public.app_role) AND EXISTS");
    expect(body).toContain(`r.id = ${table}.route_id AND r.driver_id = auth.uid()`);
  });
});
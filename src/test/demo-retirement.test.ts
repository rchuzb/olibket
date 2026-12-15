import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("drizzle/migrations/0015_retire_public_demo_access_and_disable_demo_payments.sql", "utf8");

describe("Retired public demo security contracts", () => {
  it("denies retired accounts through reads, roles, membership, and writes", () => {
    expect(sql).toContain("AS RESTRICTIVE FOR ALL TO authenticated");
    expect(sql).toContain("d.user_id=auth.uid() OR d.user_id=_user_id");
    expect(sql).toContain("SELECT public.demo_account_access_allowed() AND EXISTS");
    expect(sql).toContain("BEFORE INSERT OR UPDATE OR DELETE");
    expect(sql).toContain("auth.uid() IS NOT NULL AND NOT public.demo_account_access_allowed()");
    for (const path of ["src/routes/index.tsx", "src/routes/yoriqnoma.tsx", "README.md"]) {
      const source = readFileSync(path, "utf8");
      expect(source).not.toContain("DEMO_PASSWORD");
      expect(source).not.toMatch(/OlibKet-demo-\d{4}/);
    }
  });

  it("disables direct simulated payments without deleting historical records", () => {
    const start = sql.indexOf("CREATE OR REPLACE FUNCTION public.demo_pay(");
    const body = sql.slice(start, sql.indexOf("$function$;", start));
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain("RAISE EXCEPTION");
    expect(body).not.toMatch(/\b(?:INSERT|UPDATE|DELETE)\b/);
    expect(sql).toContain("FROM PUBLIC, anon, authenticated, service_role");
    const billing = readFileSync("src/routes/hisob.tsx", "utf8");
    expect(billing).not.toContain('rpc("demo_pay"');
    expect(billing).toContain('from("demo_payment_transactions").select("*")');
  });

  it("removes billing resets from the replacement demo-reset function", () => {
    expect(sql).toContain("d:=replace(d,'DELETE FROM demo_payment_transactions");
    expect(sql).toContain("'-- Billing history is retained.'");
    expect(sql).toContain("d:=replace(d,'UPDATE demo_billing_accounts SET balance_uzs=-18000");
    expect(sql).toContain("'-- Existing billing balances are retained.'");
  });

  it("also denies retired access through direct street and route-read helpers", () => {
    const helpers = readFileSync("drizzle/migrations/0016_deny_retired_demo_read_helpers.sql", "utf8");
    expect(helpers).toContain("SELECT public.demo_account_access_allowed() AND EXISTS");
    expect(helpers).toContain("'WHERE s.active AND public.demo_account_access_allowed()'");
  });
});
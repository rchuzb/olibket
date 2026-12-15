import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = "drizzle/migrations";
const read = (name: string) => readFileSync(`${dir}/${name}`, "utf8");
const iso = read("0017_organization_isolation.sql");
const demo = read("0018_demo_session_provisioning.sql");

describe("Organisation isolation contracts", () => {
  it("restricts every operational table to the caller's organisation for direct reads and for backend functions", () => {
    expect(iso).toContain("AS RESTRICTIVE FOR ALL TO authenticated USING (organization_id=(SELECT public.current_org()))");
    expect(iso).toContain("FOR ALL TO olib_definer USING (organization_id=(SELECT public.current_org()))");
    for (const t of ["streets", "households", "vehicles", "routes", "waste_requests", "collection_events", "notifications", "user_roles", "ai_recommendations", "interview_evidence", "demo_payment_transactions"])
      expect(iso).toContain(`'${t}'`);
    expect(iso).toContain("USING (id=auth.uid() OR public.same_org_user(id))"); // profiles
  });
  it("treats an expired demo organisation and a retired account as having no organisation", () => {
    expect(iso).toContain("(o.expires_at IS NULL OR o.expires_at>now())");
    expect(iso).toContain("NOT EXISTS(SELECT 1 FROM public.retired_demo_accounts d WHERE d.user_id=auth.uid())");
    expect(iso).toContain("auth.uid() IS NULL OR public.current_org() IS NULL OR NOT public.has_role(auth.uid(), _role)");
  });
  it("lets only the server create or purge demo environments, always synthetic and time-limited", () => {
    expect(demo).toContain("REVOKE EXECUTE ON FUNCTION public.provision_demo_org(uuid), public.purge_expired_demo_orgs(), public.active_demo_org_count() FROM PUBLIC, anon, authenticated");
    expect(demo).toContain("now()+interval '12 hours'");
    expect(demo).not.toMatch(/is_demo[^,)]*false/);
    const fn = readFileSync("src/lib/demo.functions.ts", "utf8");
    expect(fn).toContain("@demo.olibket.invalid");
    expect(fn).not.toMatch(/password\s*[:=]\s*["'`][^$]/); // no fixed password
  });
  it("re-owns backend functions after every later migration that defines one", () => {
    const later = readdirSync(dir).filter((f) => f.endsWith(".sql") && f > "0017").sort();
    for (const f of later) {
      const sql = read(f);
      if (/SECURITY DEFINER/.test(sql) && !/provision_demo_org|purge_expired_demo_orgs/.test(sql) || /EXECUTE n;/.test(sql))
        expect(sql, f).toContain("SELECT public._reown_definers();");
    }
  });
  it("re-checks household plans on the server and blocks demo hypothesis confirmation", () => {
    const plan = read("0020_daily_plan_household_segments.sql");
    expect(plan).toContain("IF kg>cap THEN RAISE EXCEPTION");
    expect(plan).toContain("GROUP BY h HAVING count(*)>1");
    expect(plan).toContain("REVOKE EXECUTE ON FUNCTION public._trip_check(uuid[],uuid,uuid,timestamptz,timestamptz), public._schedule_trip(uuid[],uuid,uuid,timestamptz,timestamptz,uuid) FROM PUBLIC, anon, authenticated");
    expect(read("0025_assign_requests_keeps_trip_households.sql")).toContain("a split street is never restored here");
    expect(read("0021_breakdown_release_and_hypothesis_guard.sql")).toContain("DEMO muhitida gipotezani tasdiqlab bo‘lmaydi");
  });
});

import { describe, expect, it } from "vitest";
import { buildCases, openComplaintCount } from "@/lib/cases";

const t = (id: string, status: string, dispute_id: string | null = null) => ({ id, status, created_at: "2026-11-28T10:00:00Z", household_id: "h", route_id: null, dispute_id, category: "waste_left" });
const d = (id: string, status: string) => ({ id, status, created_at: "2026-11-28T09:00:00Z", household_id: "h" });

describe("buildCases", () => {
  it("counts a dispute mirrored into a ticket only once", () => {
    const cases = buildCases([t("t1", "new", "d1")], [d("d1", "open")], []);
    expect(cases).toHaveLength(1);
    expect(openComplaintCount(cases)).toBe(1);
  });
  it("keeps an unmirrored dispute and excludes resolved items and corrections from the complaint count", () => {
    const cases = buildCases([t("t1", "resolved"), t("t2", "in_review")], [d("d2", "open")], [{ id: "c1", status: "pending_review", created_at: "2026-11-28T08:00:00Z" }]);
    expect(cases).toHaveLength(4);
    expect(openComplaintCount(cases)).toBe(2);
    expect(cases.find((c) => c.id === "c1")?.status).toBe("new");
  });
});

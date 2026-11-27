import { describe, expect, it } from "vitest";
import { recommend, thresholdCount, type StreetDemandRow } from "@/lib/demand";

const now = new Date("2026-11-27T12:00:00Z").getTime();
const base: StreetDemandRow = {
  street_id: "s", name: "Namuna", active_households: 10, demand_households: 6, unscheduled_households: 6,
  demand_threshold_percent: 70, maximum_wait_days: 15, oldest_open_at: new Date(now - 6 * 86_400_000).toISOString(),
  next_route_id: null, next_route_status: null, next_route_start: null, next_route_end: null, last_completed_collection_at: null,
};

describe("street demand", () => {
  it("10 households at 70% need 7 distinct households", () => {
    expect(thresholdCount(10, 70)).toBe(7);
  });
  it("6 of 10 does not trigger a recommendation", () => {
    expect(recommend(base, now).recommended).toBe(false);
  });
  it("7 of 10 triggers a threshold recommendation", () => {
    const r = recommend({ ...base, demand_households: 7, unscheduled_households: 7 }, now);
    expect(r.recommended).toBe(true);
    expect(r.priority).toBe(3);
  });
  it("max wait overdue recommends even below threshold, with top priority over threshold", () => {
    const r = recommend({ ...base, demand_households: 1, unscheduled_households: 1, oldest_open_at: new Date(now - 16 * 86_400_000).toISOString() }, now);
    expect(r.recommended).toBe(true);
    expect(r.priority).toBe(1);
  });
  it("an already scheduled street is not recommended again", () => {
    const r = recommend({ ...base, demand_households: 8, unscheduled_households: 1, next_route_id: "r", next_route_status: "scheduled",
      next_route_end: new Date(now + 3_600_000).toISOString() }, now);
    expect(r.recommended).toBe(false);
  });
  it("an overdue existing commitment is honored first regardless of threshold", () => {
    const r = recommend({ ...base, demand_households: 1, next_route_id: "r", next_route_status: "scheduled",
      next_route_end: new Date(now - 3_600_000).toISOString() }, now);
    expect(r.recommended).toBe(true);
    expect(r.priority).toBe(0);
  });
});

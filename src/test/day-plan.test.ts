import { describe, expect, it } from "vitest";
import { datasetSchema, planDay, type CopilotDataset } from "@/lib/copilot";

const NOW = Date.parse("2026-12-15T04:00:00Z");
const START = "2026-12-15T05:00:00.000Z";
const street = (id: string, houses: number, totalKg: number, demand: number, dueDays: number, lat = 40.11) => ({
  street_id: id, name: `Ko‘cha ${id}`, neighborhood: "M", is_demo: true, estimated_kg: totalKg, weight_source: "demo",
  active_households: houses, demand_households: demand, unscheduled_households: demand, demand_threshold_percent: 70,
  service_due_at: new Date(NOW + dueDays * 86400000).toISOString(), next_route_id: null, latitude: lat, longitude: 67.82,
  households: Array.from({ length: houses }, (_, i) => ({ id: `${id}-${i + 1}`, house_number: String(i + 1), kg: totalKg / houses })),
});
const vehicle = (id: string, over: Record<string, unknown> = {}) => ({
  id, display_name: `Mashina ${id}`, plate_number: id, operational_status: "available", payload_capacity_kg: 3200, current_load_kg: 0,
  safety_margin_percent: 5, supported_waste: ["household"], fuel_l_per_100km: 28, is_demo: true, assigned_mahallas: [], last_inspection_date: null, ...over,
});
const dataset = (over: Record<string, unknown> = {}): CopilotDataset =>
  datasetSchema.parse({
    streets: [street("a", 75, 850, 60, 10), street("big", 78, 4000, 60, 10, 40.116)], vehicles: [vehicle("v1")], drivers: [{ id: "d1", full_name: "H" }], routes: [], recommendations: [], incidents: [],
    settings: { one_bag_min: 5, one_bag_max: 15, two_three_min: 15, two_three_max: 40, more_min: 40, more_max: 80, unrequested_household_kg: 5 },
    organization: { name: "DEMO", is_demo: true, depot_latitude: 40.105, depot_longitude: 67.815, disposal_latitude: 40.135, disposal_longitude: 67.855, disposal_name: null },
    ...over,
  });
let n = 0;
const opts = { start: START, now: NOW, newId: () => `t${++n}` };

describe("planDay: capacity-aware daily plan", () => {
  it("splits a 4,000 kg street of 78 households across trips of a 3,200 kg vehicle with a 5% margin", () => {
    const plan = planDay(dataset(), opts);
    const split = plan.splits.find((s) => s.streetId === "big");
    expect(split?.parts.length).toBeGreaterThan(1);
    for (const t of plan.trips) expect(t.kg).toBeLessThanOrEqual(3040 + 1e-6);
    const ids = plan.trips.flatMap((t) => t.stops.flatMap((s) => s.householdIds));
    expect(new Set(ids).size).toBe(ids.length); // no household assigned twice
    expect(ids.filter((id) => id.startsWith("big-")).length).toBe(78); // no household lost
    expect(plan.exceptions).toEqual([]);
    expect(plan.unplanned).toEqual([]);
  });
  it("uses usable capacity after the safety margin, not the nominal payload", () => {
    const plan = planDay(dataset({ streets: [street("x", 100, 3100, 100, 10)] }), opts);
    expect(plan.trips.length).toBe(2);
    expect(plan.trips[0]?.capacity).toBeCloseTo(3040);
  });
  it("serves an overdue street below the demand threshold before a high-demand street", () => {
    const plan = planDay(dataset({ streets: [street("busy", 70, 800, 65, 5), street("late", 70, 700, 20, -1)] }), opts);
    expect(plan.trips[0]?.stops[0]?.streetId).toBe("late");
    expect(plan.trips[0]?.stops[0]?.urgent).toBe(true);
  });
  it("raises an exception for a single household heavier than any usable load", () => {
    const s = street("h", 2, 100, 2, 10);
    s.households[0] = { id: "h-1", house_number: "1", kg: 5000 };
    const plan = planDay(dataset({ streets: [s] }), opts);
    expect(plan.exceptions).toEqual([{ streetId: "h", name: "Ko‘cha h", house: "1", kg: 5000 }]);
    expect(plan.trips.flatMap((t) => t.stops.flatMap((x) => x.householdIds))).toEqual(["h-2"]);
  });
  it("never plans broken, unknown-capacity or incompatible vehicles, and needs a driver", () => {
    const bad = [vehicle("b", { operational_status: "broken" }), vehicle("u", { payload_capacity_kg: null }), vehicle("s", { supported_waste: ["construction"] })];
    expect(planDay(dataset({ vehicles: bad }), opts).trips).toEqual([]);
    const noDriver = planDay(dataset({ drivers: [] }), opts);
    expect(noDriver.trips).toEqual([]);
    expect(noDriver.missing).toContain("Haydovchi biriktirilmagan.");
  });
  it("starts after an existing commitment of the same vehicle and leaves time to unload between trips", () => {
    const routes = [{ id: "r", route_number: 1, vehicle_id: "v1", driver_id: "d1", status: "scheduled", planned_start_at: START, planned_end_at: "2026-12-15T07:00:00.000Z", remaining_kg: 0, remaining_households: 0, is_demo: true }];
    const plan = planDay(dataset({ routes }), opts);
    expect(Date.parse(plan.trips[0]?.start ?? "")).toBeGreaterThanOrEqual(Date.parse("2026-12-15T07:40:00.000Z"));
    for (let i = 1; i < plan.trips.length; i++) expect(Date.parse(plan.trips[i]?.start ?? "") - Date.parse(plan.trips[i - 1]?.end ?? "")).toBeGreaterThanOrEqual(40 * 60000);
  });
  it("includes the legs to the disposal site and back to the depot in the distance", () => {
    const plan = planDay(dataset({ streets: [street("a", 10, 100, 10, 10)] }), opts);
    expect(plan.trips.length).toBe(1);
    expect(plan.planKm).toBeCloseTo(plan.baseline.km ?? -1, 6); // one street, one trip: same loop as the baseline
    expect(planDay(dataset({ organization: null }), opts).planKm).toBeNull();
  });
});

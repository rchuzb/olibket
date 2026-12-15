import { describe, it, expect } from "vitest";
import {
  capacityState,
  planGroups,
  priority,
  usableCapacity,
  efficiency,
  emptyEfficiency,
  availableVehicles,
  type FleetVehicle,
  type PlanStreet,
  type CopilotDataset,
} from "@/lib/copilot";
const vehicle: FleetVehicle = {
  id: "v",
  display_name: "DEMO",
  plate_number: "DEMO",
  operational_status: "available",
  payload_capacity_kg: 3200,
  current_load_kg: 0,
  safety_margin_percent: 0,
  supported_waste: ["household"],
  fuel_l_per_100km: null,
  is_demo: true,
  assigned_mahallas: [],
  last_inspection_date: null,
};
const street = (id: string, kg: number): PlanStreet => ({
  households: [],
  street_id: id,
  name: id,
  neighborhood: "demo",
  is_demo: true,
  estimated_kg: kg,
  weight_source: "demo",
  active_households: 75,
  demand_households: 53,
  unscheduled_households: 53,
  demand_threshold_percent: 70,
  service_due_at: "2030-01-01",
  next_route_id: null,
  latitude: 40,
  longitude: 67,
});
describe("Copilot hard rules", () => {
  it("never fits all four demo streets (3400 kg) into a 3200 kg vehicle", () => {
    const result = planGroups(
      [street("A", 850), street("B", 950), street("C", 700), street("D", 900)],
      vehicle,
    );
    expect(result.groups).toHaveLength(2);
    expect(result.groups.flat()).toHaveLength(4);
    expect(result.groups.every((g) => g.reduce((n, s) => n + s.estimated_kg, 0) <= 3200)).toBe(
      true,
    );
  });
  it("allows A+B+C at 2500 kg and leaves 700 kg", () => {
    const g = planGroups([street("A", 850), street("B", 950), street("C", 700)], vehicle);
    expect(g.groups).toHaveLength(1);
    expect((usableCapacity(vehicle) ?? 0) - 2500).toBe(700);
  });
  it("prioritizes mandatory service even with zero app requests", () => {
    const due = { ...street("due", 700), demand_households: 0, service_due_at: "2026-01-01" };
    expect(priority(due, Date.parse("2026-02-01")).urgent).toBe(true);
    expect(planGroups([due], vehicle, Date.parse("2026-02-01")).groups).toHaveLength(1);
  });
  it("subtracts current load and a configurable safety margin", () => {
    expect(usableCapacity({ ...vehicle, current_load_kg: 500, safety_margin_percent: 10 })).toBe(
      2380,
    );
  });
  it("blocks construction-only or broken vehicles", () => {
    expect(
      planGroups([street("A", 850)], { ...vehicle, supported_waste: ["construction"] }).groups,
    ).toHaveLength(0);
    expect(
      planGroups([street("A", 850)], { ...vehicle, operational_status: "broken" }).groups,
    ).toHaveLength(0);
  });
  it("does not mix synthetic and real street groups", () => {
    expect(
      planGroups([street("A", 850), { ...street("R", 700), is_demo: false }], vehicle).groups,
    ).toHaveLength(2);
  });
  it("does not invent proximity when coordinates are missing", () => {
    expect(
      planGroups([street("A", 850), { ...street("B", 950), latitude: null }], vehicle).groups,
    ).toHaveLength(2);
  });
  it("hands a street exceeding one load to household-level planning instead of refusing it", () => {
    const r = planGroups([street("big", 3400), street("A", 850)], vehicle);
    expect(r.needsSplit.map((s) => s.name)).toEqual(["big"]);
    expect(r.groups.flat().map((s) => s.name)).toEqual(["A"]);
  });
  it("uses exact utilization boundaries and prohibits above 100 percent", () => {
    expect(capacityState(1920, 3200)).toBe("normal");
    expect(capacityState(2720, 3200)).toBe("near_full");
    expect(capacityState(3201, 3200)).toBe("prohibited");
  });
  it("excludes vehicles with overlapping assignments", () => {
    const d = {
      vehicles: [vehicle],
      routes: [
        {
          id: "r",
          vehicle_id: "v",
          driver_id: "d",
          status: "scheduled",
          planned_start_at: "2026-12-15T10:00Z",
          planned_end_at: "2026-12-15T12:00Z",
        },
      ],
    } as CopilotDataset;
    expect(availableVehicles(d, "2026-12-15T11:00Z", "2026-12-15T13:00Z")).toHaveLength(0);
  });
});
describe("Economic formulas", () => {
  it("calculates saved trips and trip reduction", () => {
    const x = efficiency({ ...emptyEfficiency, baselineTrips: 4, comparisonTrips: 2 });
    expect(x.savedTrips).toBe(2);
    expect(x.reductionPercent).toBe(50);
  });
  it("calculates saved distance, fuel and fuel savings", () => {
    const x = efficiency({
      ...emptyEfficiency,
      baselineKm: 100,
      comparisonKm: 60,
      fuelPer100Km: 25,
      fuelPrice: 12000,
    });
    expect(x.savedKm).toBe(40);
    expect(x.savedFuel).toBe(10);
    expect(x.fuelSavings).toBe(120000);
  });
  it("shows negative savings for additional distance", () => {
    const x = efficiency({
      ...emptyEfficiency,
      baselineKm: 60,
      comparisonKm: 100,
      fuelPer100Km: 25,
      fuelPrice: 12000,
    });
    expect(x.fuelSavings).toBe(-120000);
  });
  it("does not divide by zero or invent missing costs", () => {
    const x = efficiency({
      ...emptyEfficiency,
      baselineTrips: 0,
      comparisonTrips: 2,
      households: 0,
      weightKg: 0,
    });
    expect(x.reductionPercent).toBeNull();
    expect(x.costPerHousehold).toBeNull();
    expect(x.costPerTonne).toBeNull();
    expect(x.savedFuel).toBeNull();
  });
  it("calculates cost per household and tonne", () => {
    const x = efficiency({
      ...emptyEfficiency,
      comparisonKm: 60,
      costPerKm: 2000,
      households: 75,
      weightKg: 2500,
    });
    expect(x.costPerHousehold).toBe(1600);
    expect(x.costPerTonne).toBe(48000);
  });
});

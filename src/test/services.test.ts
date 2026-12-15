import { describe, expect, it } from "vitest";
import { householdMonthly, repeatReasons, repeatSummary, tariffOn, tonnageCost, vehicleFit } from "@/lib/services";

const truck = { display_name: "Maxsus", operational_status: "available", supported_waste: ["construction", "bulky"], payload_capacity_kg: 5000, safety_margin_percent: 5, current_load_kg: 0 };

describe("special waste vehicle compatibility", () => {
  it("accepts a working vehicle that supports the waste type and has room", () => {
    expect(vehicleFit({ waste_type: "construction", est_weight_kg: 4750 }, truck)).toBeNull();
  });
  it("refuses broken, incompatible, unconfigured and too small vehicles", () => {
    expect(vehicleFit({ waste_type: "bulky", est_weight_kg: 100 }, { ...truck, operational_status: "broken" })).not.toBeNull();
    expect(vehicleFit({ waste_type: "bulky", est_weight_kg: 100 }, { ...truck, supported_waste: ["household"] })).not.toBeNull();
    expect(vehicleFit({ waste_type: "bulky", est_weight_kg: 100 }, { ...truck, payload_capacity_kg: null })).not.toBeNull();
    expect(vehicleFit({ waste_type: "bulky", est_weight_kg: 4751 }, truck)).not.toBeNull();
  });
  it("counts the load already on board against the free capacity", () => {
    expect(vehicleFit({ waste_type: "bulky", est_weight_kg: 750 }, { ...truck, current_load_kg: 4000 })).toBeNull();
    expect(vehicleFit({ waste_type: "bulky", est_weight_kg: 751 }, { ...truck, current_load_kg: 4000 })).not.toBeNull();
  });
});

describe("regional tariffs", () => {
  const t = (category: string, amount_uzs: number, effective_from: string, effective_to: string | null = null) => ({ category, amount_uzs, effective_from, effective_to });
  const list = [t("household_person_month", 8500, "2026-05-15"), t("legal_entity_tonne", 140000, "2026-05-15"), t("sanitation_delivery_tonne", 304000, "2026-05-15"), t("landfill_tonne", 34800, "2026-05-15")];
  it("uses the Jizzakh reference amounts from their start date, 15 May 2026", () => {
    expect(tariffOn(list, "household_person_month", "2026-05-15")?.amount_uzs).toBe(8500);
    expect(tariffOn(list, "legal_entity_tonne", "2026-12-15")?.amount_uzs).toBe(140000);
    expect(tariffOn(list, "sanitation_delivery_tonne", "2026-12-15")?.amount_uzs).toBe(304000);
    expect(tariffOn(list, "landfill_tonne", "2026-12-15")?.amount_uzs).toBe(34800);
    expect(tariffOn(list, "household_person_month", "2026-05-14")).toBeNull();
  });
  it("prefers the newest tariff in force and ignores ended ones", () => {
    const more = [...list, t("legal_entity_tonne", 150000, "2027-01-01"), t("landfill_tonne", 30000, "2026-01-01", "2026-05-14")];
    expect(tariffOn(more, "legal_entity_tonne", "2027-02-01")?.amount_uzs).toBe(150000);
    expect(tariffOn(more, "legal_entity_tonne", "2026-12-31")?.amount_uzs).toBe(140000);
    expect(tariffOn(more, "landfill_tonne", "2026-06-01")?.amount_uzs).toBe(34800);
  });
  it("calculates a household's month and a tonnage charge", () => {
    expect(householdMonthly(4, 8500)).toBe(34000);
    expect(tonnageCost(2500, 140000)).toBe(350000);
  });
});

describe("repeated visits", () => {
  it("treats capacity, deadline and breakdown trips as necessary, planning misses as avoidable", () => {
    expect(repeatReasons["capacity_full"]?.cls).toBe("necessary");
    expect(repeatReasons["mandatory_deadline"]?.cls).toBe("necessary");
    expect(repeatReasons["breakdown"]?.cls).toBe("necessary");
    expect(repeatReasons["planning_error"]?.cls).toBe("avoidable");
    expect(repeatReasons["missed_household"]?.cls).toBe("avoidable");
    expect(repeatReasons["other"]?.cls).toBeNull();
  });
  it("counts only avoidable visits as possible savings", () => {
    const s = repeatSummary([
      { classification: "necessary", extra_km: 12, extra_minutes: 40 },
      { classification: "avoidable", extra_km: 8, extra_minutes: 25 },
      { classification: "avoidable", extra_km: null, extra_minutes: null },
    ]);
    expect(s).toMatchObject({ total: 3, necessary: 1, avoidable: 2, totalKm: 20, necessaryKm: 12, avoidableKm: 8, avoidableMinutes: 25, withoutKm: 1 });
  });
});

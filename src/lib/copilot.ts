import { z } from "zod";
const num = z.number().finite().nonnegative();
export const vehicleSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  plate_number: z.string(),
  operational_status: z.string(),
  payload_capacity_kg: num.nullable(),
  current_load_kg: num,
  safety_margin_percent: num,
  supported_waste: z.array(z.string()),
  fuel_l_per_100km: num.nullable(),
  is_demo: z.boolean(),
  assigned_mahallas: z.array(z.string()),
  last_inspection_date: z.string().nullable(),
});
export const streetSchema = z.object({
  street_id: z.string(),
  name: z.string(),
  neighborhood: z.string(),
  is_demo: z.boolean(),
  estimated_kg: num,
  weight_source: z.string(),
  active_households: num,
  demand_households: num,
  unscheduled_households: num,
  demand_threshold_percent: num,
  service_due_at: z.string(),
  next_route_id: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
});
const routeSchema = z.object({
  id: z.string(),
  route_number: z.number().nullable(),
  vehicle_id: z.string(),
  driver_id: z.string(),
  status: z.string(),
  planned_start_at: z.string(),
  planned_end_at: z.string(),
  remaining_kg: num,
  remaining_households: num,
  is_demo: z.boolean(),
});
export const recommendationSchema = z.object({
  id: z.string(),
  street_ids: z.array(z.string()),
  vehicle_id: z.string(),
  driver_id: z.string(),
  planned_start_at: z.string(),
  planned_end_at: z.string(),
  estimated_kg: num,
  explanation: z.string(),
  priority: z.string(),
  status: z.string(),
  route_id: z.string().nullable(),
  is_demo: z.boolean(),
});
const incidentSchema = z.object({
  id: z.string(),
  route_id: z.string(),
  vehicle_id: z.string(),
  reason: z.string(),
  occurred_at: z.string(),
  status: z.string(),
  replacement_vehicle_id: z.string().nullable(),
  remaining_kg: num,
  remaining_households: num,
  route_number: z.number().nullable(),
  is_demo: z.boolean(),
});
export const datasetSchema = z.object({
  streets: z.array(streetSchema),
  vehicles: z.array(vehicleSchema),
  drivers: z.array(z.object({ id: z.string(), full_name: z.string() })),
  routes: z.array(routeSchema),
  recommendations: z.array(recommendationSchema),
  incidents: z.array(incidentSchema),
  settings: z.object({
    one_bag_min: num,
    one_bag_max: num,
    two_three_min: num,
    two_three_max: num,
    more_min: num,
    more_max: num,
    unrequested_household_kg: num,
  }),
});
export type FleetVehicle = z.infer<typeof vehicleSchema>;
export type PlanStreet = z.infer<typeof streetSchema>;
export type CopilotDataset = z.infer<typeof datasetSchema>;
export type Recommendation = z.infer<typeof recommendationSchema>;
export const usableCapacity = (v: FleetVehicle) =>
  v.payload_capacity_kg === null
    ? null
    : v.payload_capacity_kg * (1 - v.safety_margin_percent / 100) - v.current_load_kg;
export function capacityState(load: number, capacity: number | null) {
  if (capacity === null || capacity <= 0) return "unknown";
  const p = (load / capacity) * 100;
  return p > 100 ? "prohibited" : p >= 85 ? "near_full" : p >= 60 ? "normal" : "low";
}
export function priority(s: PlanStreet, now = Date.now()) {
  const overdue = Date.parse(s.service_due_at) <= now;
  const percent = s.active_households > 0 ? (s.demand_households / s.active_households) * 100 : 0;
  return {
    score: overdue
      ? 1000 + Math.floor((now - Date.parse(s.service_due_at)) / 86400000)
      : percent >= s.demand_threshold_percent
        ? 100 + percent
        : percent,
    urgent: overdue,
    reason: overdue
      ? "Majburiy xizmat muddati o‘tgan"
      : percent >= s.demand_threshold_percent
        ? "So‘rovlar chegarasi to‘lgan"
        : "Talab va taxminiy yuk bo‘yicha",
  };
}
export function overlaps(a: string, b: string, c: string, d: string) {
  return Date.parse(a) < Date.parse(d) && Date.parse(c) < Date.parse(b);
}
export function availableVehicles(
  data: CopilotDataset,
  start: string,
  end: string,
  excludeRoute?: string,
) {
  return data.vehicles.filter(
    (v) =>
      v.operational_status !== "broken" &&
      v.payload_capacity_kg !== null &&
      v.supported_waste.includes("household") &&
      !data.routes.some(
        (r) =>
          r.id !== excludeRoute &&
          r.vehicle_id === v.id &&
          overlaps(start, end, r.planned_start_at, r.planned_end_at),
      ),
  );
}
export function availableDrivers(
  data: CopilotDataset,
  start: string,
  end: string,
  excludeRoute?: string,
) {
  return data.drivers.filter(
    (d) =>
      !data.routes.some(
        (r) =>
          r.id !== excludeRoute &&
          r.driver_id === d.id &&
          overlaps(start, end, r.planned_start_at, r.planned_end_at),
      ),
  );
}
export function geographicKm(a: PlanStreet, b: PlanStreet) {
  if (a.latitude === null || a.longitude === null || b.latitude === null || b.longitude === null)
    return null;
  const rad = Math.PI / 180;
  const dlat = (b.latitude - a.latitude) * rad,
    dlng = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dlng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Priority-first, capacity-feasible grouping; geographic estimates, not a road solver. */
export function planGroups(streets: PlanStreet[], v: FleetVehicle, now = Date.now()) {
  const capacity = usableCapacity(v);
  const groups: PlanStreet[][] = [];
  const blocked: PlanStreet[] = [];
  if (
    capacity === null ||
    capacity <= 0 ||
    v.operational_status === "broken" ||
    !v.supported_waste.includes("household")
  )
    return { groups, blocked: streets };
  const eligible = streets
    .filter((s) => !s.next_route_id && (s.demand_households > 0 || priority(s, now).urgent))
    .sort(
      (a, b) => priority(b, now).score - priority(a, now).score || b.estimated_kg - a.estimated_kg,
    );
  for (const s of eligible) {
    if (s.estimated_kg > capacity) {
      blocked.push(s);
      continue;
    }
    const group = groups.find(
      (g) =>
        g.every((x) => x.is_demo === s.is_demo && (geographicKm(x, s) ?? Infinity) <= 2) &&
        g.reduce((n, x) => n + x.estimated_kg, 0) + s.estimated_kg <= capacity,
    );
    if (group) group.push(s);
    else groups.push([s]);
  }
  return { groups, blocked };
}
const nullable = num.nullable();
export const efficiencySchema = z.object({
  baselineTrips: nullable,
  comparisonTrips: nullable,
  baselineKm: nullable,
  comparisonKm: nullable,
  fuelPer100Km: nullable,
  fuelPrice: nullable,
  costPerKm: nullable,
  driverHours: nullable,
  weightKg: nullable,
  households: nullable,
});
export type EfficiencyInputs = z.infer<typeof efficiencySchema>;
export const emptyEfficiency: EfficiencyInputs = {
  baselineTrips: null,
  comparisonTrips: null,
  baselineKm: null,
  comparisonKm: null,
  fuelPer100Km: null,
  fuelPrice: null,
  costPerKm: null,
  driverHours: null,
  weightKg: null,
  households: null,
};
export function efficiency(x: EfficiencyInputs) {
  const savedTrips =
    x.baselineTrips !== null && x.comparisonTrips !== null
      ? x.baselineTrips - x.comparisonTrips
      : null;
  const savedKm =
    x.baselineKm !== null && x.comparisonKm !== null ? x.baselineKm - x.comparisonKm : null;
  const savedFuel =
    savedKm !== null && x.fuelPer100Km !== null ? (savedKm * x.fuelPer100Km) / 100 : null;
  const fuelSavings = savedFuel !== null && x.fuelPrice !== null ? savedFuel * x.fuelPrice : null;
  const operatingSavings = savedKm !== null && x.costPerKm !== null ? savedKm * x.costPerKm : null;
  const cost =
    x.comparisonKm !== null && x.costPerKm !== null ? x.comparisonKm * x.costPerKm : null;
  return {
    savedTrips,
    savedKm,
    savedFuel,
    fuelSavings,
    operatingSavings,
    reductionPercent:
      savedTrips !== null && x.baselineTrips !== null && x.baselineTrips > 0
        ? (savedTrips / x.baselineTrips) * 100
        : null,
    costPerHousehold:
      cost !== null && x.households !== null && x.households > 0 ? cost / x.households : null,
    costPerTonne:
      cost !== null && x.weightKg !== null && x.weightKg > 0 ? cost / (x.weightKg / 1000) : null,
  };
}
export function fallbackIntent(question: string) {
  const q = question.toLowerCase();
  if (/buz|nosoz|полом|слом/.test(q)) return "breakdowns";
  if (/teja|yoqilg|эконом|топлив/.test(q)) return "savings";
  if (/muddat|kechik|срок|просроч/.test(q)) return "deadlines";
  return "routes";
}
export function assistantAnswer(intent: string, data: CopilotDataset) {
  if (intent === "savings")
    return "Tejamni hisoblash uchun bazaviy va taqqoslanadigan masofa, qatnovlar soni, yoqilg‘i sarfi va narxi kerak. Iqtisodiy tahlilda haqiqiy qiymatlarni kiriting. Hozir tasdiqlangan tejam ko‘rsatilmaydi.";
  if (intent === "breakdowns") {
    const list = data.incidents.filter((i) => i.status === "pending");
    return list.length
      ? list
          .map(
            (i) =>
              `${data.vehicles.find((v) => v.id === i.vehicle_id)?.display_name ?? "Transport"}: ${i.remaining_households} ta qayd etilmagan uy, taxminiy ${Math.round(i.remaining_kg)} kg. Zaxira transport va yangi vaqtni inson tasdiqlashi kerak.`,
          )
          .join("\n")
      : "Ochiq transport nosozligi qayd etilmagan.";
  }
  const streets = data.streets
    .filter(
      (s) =>
        !s.next_route_id &&
        (intent === "deadlines"
          ? priority(s).urgent
          : s.demand_households > 0 || priority(s).urgent),
    )
    .sort((a, b) => priority(b).score - priority(a).score)
    .slice(0, 8);
  return streets.length
    ? streets
        .map(
          (s) =>
            `${s.name}${s.is_demo ? " [DEMO]" : ""}: ${priority(s).reason}. Taxminiy ${Math.round(s.estimated_kg)} kg, ${s.demand_households}/${s.active_households} uy. Tasdiqlashdan oldin transport sig‘imi va vaqtni tekshiring.`,
        )
        .join("\n")
    : "Hozir yangi reys talab qiladigan ko‘cha aniqlanmadi.";
}

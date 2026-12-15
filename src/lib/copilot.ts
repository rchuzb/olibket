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
  /** Active households not yet on an unfinished trip, in house order, with estimated weight. */
  households: z.array(z.object({ id: z.string(), house_number: z.string(), kg: num })).default([]),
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
  household_ids: z.array(z.string()).nullable().default(null),
  plan_id: z.string().nullable().default(null),
  trip_no: z.number().nullable().default(null),
  distance_km: z.number().nullable().default(null),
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
  organization: z
    .object({
      name: z.string(),
      is_demo: z.boolean(),
      depot_latitude: z.number().nullable(),
      depot_longitude: z.number().nullable(),
      disposal_latitude: z.number().nullable(),
      disposal_longitude: z.number().nullable(),
      disposal_name: z.string().nullable(),
    })
    .nullable()
    .default(null),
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
/**
 * Whole-street grouping for the manual single-trip builder; geographic estimates, not a road solver.
 * A street heavier than one usable load is never refused: it is returned in needsSplit and planned
 * by planDay, which divides it into household groups.
 */
export function planGroups(streets: PlanStreet[], v: FleetVehicle, now = Date.now()) {
  const capacity = usableCapacity(v);
  const groups: PlanStreet[][] = [];
  const needsSplit: PlanStreet[] = [];
  if (
    capacity === null ||
    capacity <= 0 ||
    v.operational_status === "broken" ||
    !v.supported_waste.includes("household")
  )
    return { groups, needsSplit };
  const eligible = streets
    .filter((s) => !s.next_route_id && (s.demand_households > 0 || priority(s, now).urgent))
    .sort(
      (a, b) => priority(b, now).score - priority(a, now).score || b.estimated_kg - a.estimated_kg,
    );
  for (const s of eligible) {
    if (s.estimated_kg > capacity) {
      needsSplit.push(s);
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
  return { groups, needsSplit };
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


// ---- Whole-day planning with household-level street splitting ----
export type PlanStop = { streetId: string; name: string; householdIds: string[]; houses: string; households: number; kg: number; urgent: boolean; reason: string; isDemo: boolean };
export type PlanTrip = { id: string; tripNo: number; vehicleId: string; driverId: string; start: string; end: string; stops: PlanStop[]; kg: number; capacity: number; km: number | null; fuelL: number | null };
export type DayPlan = {
  trips: PlanTrip[];
  /** Streets served by more than one trip because their load exceeds one usable vehicle load. */
  splits: { streetId: string; name: string; totalKg: number; parts: { tripNo: number; houses: string; households: number; kg: number }[] }[];
  /** Single households heavier than any usable vehicle load: a dispatcher must decide. */
  exceptions: { streetId: string; name: string; house: string; kg: number }[];
  unplanned: { streetId: string; name: string; households: number; kg: number }[];
  missing: string[];
  /** Hypothetical comparison: every street served by its own round trips. */
  baseline: { trips: number; km: number | null };
  planKm: number | null;
  planFuelL: number | null;
};
export type PlanOptions = { start: string; tripMinutes?: number; unloadMinutes?: number; shiftHours?: number; now?: number; newId?: () => string };
type Point = { latitude: number | null; longitude: number | null };
const km = (a: Point, b: Point) => geographicKm(a as PlanStreet, b as PlanStreet);
const houseRange = (list: { house_number: string }[]) => {
  const first = list[0]?.house_number ?? "";
  const last = list[list.length - 1]?.house_number ?? "";
  return list.length <= 1 ? `${first}-uy` : `${first}–${last}-uylar`;
};
/**
 * Deterministic day plan for every eligible street: mandatory deadlines first, then demand.
 * Never exceeds usable capacity, never assigns a household twice, splits a street only when it must.
 * Distances are straight-line estimates, not a road route.
 */
export function planDay(data: CopilotDataset, opt: PlanOptions): DayPlan {
  const now = opt.now ?? Date.now();
  const tripMs = (opt.tripMinutes ?? 120) * 60000;
  const unloadMs = (opt.unloadMinutes ?? 40) * 60000;
  const startMs = Date.parse(opt.start);
  const shiftEnd = startMs + (opt.shiftHours ?? 10) * 3600000;
  const newId = opt.newId ?? (() => crypto.randomUUID());
  const missing: string[] = [];
  const fleet = data.vehicles
    .flatMap((v) => {
      if (v.operational_status === "broken" || v.payload_capacity_kg === null || !v.supported_waste.includes("household")) return [];
      const cap = v.payload_capacity_kg * (1 - v.safety_margin_percent / 100);
      return cap > 0 ? [{ v, cap }] : [];
    })
    .sort((a, b) => b.cap - a.cap || a.v.display_name.localeCompare(b.v.display_name));
  const crews = fleet.slice(0, data.drivers.length).flatMap((f, i) => {
    const d = data.drivers[i];
    return d ? [{ ...f, driver: d, free: startMs, pos: null as Point | null, active: true, last: null as PlanTrip | null }] : [];
  });
  if (fleet.length === 0) missing.push("Sig‘imi ma’lum, soz va maishiy chiqindiga mos transport yo‘q.");
  if (data.drivers.length === 0) missing.push("Haydovchi biriktirilmagan.");
  if (fleet.length > data.drivers.length && data.drivers.length > 0) missing.push(`${fleet.length} ta mos transportga ${data.drivers.length} ta haydovchi bor: reyslar ketma-ket rejalashtirildi.`);
  for (const c of crews) if (c.v.current_load_kg > 0) missing.push(`${c.v.display_name} yuklangan (${Math.round(c.v.current_load_kg)} kg): birinchi reysdan oldin yuk tushirilishi kerak.`);
  const org = data.organization;
  const depot: Point = { latitude: org?.depot_latitude ?? null, longitude: org?.depot_longitude ?? null };
  const dump: Point = { latitude: org?.disposal_latitude ?? null, longitude: org?.disposal_longitude ?? null };
  if (depot.latitude === null || dump.latitude === null) missing.push("Avtobaza yoki poligon joylashuvi kiritilmagan: masofa va yoqilg‘i hisoblanmadi.");

  const maxCap = crews.reduce((m, c) => Math.max(m, c.cap), 0);
  const exceptions: DayPlan["exceptions"] = [];
  const queue = data.streets
    .filter((s) => s.households.length > 0 && (s.demand_households > 0 || priority(s, now).urgent))
    .sort((a, b) => priority(b, now).score - priority(a, now).score || a.name.localeCompare(b.name))
    .map((s) => ({
      s,
      total: s.households.reduce((n, h) => n + h.kg, 0),
      items: s.households.filter((h) => {
        if (maxCap > 0 && h.kg > maxCap) {
          exceptions.push({ streetId: s.street_id, name: s.name, house: h.house_number, kg: h.kg });
          return false;
        }
        return true;
      }),
    }));
  const baselineTrips = maxCap > 0 ? queue.reduce((n, q) => n + Math.ceil(q.items.reduce((k, h) => k + h.kg, 0) / maxCap), 0) : 0;
  let baselineKm: number | null = 0;
  for (const q of queue) {
    const a = km(depot, q.s), b = km(q.s, dump), c = km(dump, depot);
    const trips = maxCap > 0 ? Math.ceil(q.items.reduce((k, h) => k + h.kg, 0) / maxCap) : 0;
    baselineKm = baselineKm === null || a === null || b === null || c === null ? null : baselineKm + trips * (a + b + c);
  }
  const busy = (c: (typeof crews)[number], from: number) => {
    let t = from;
    for (let moved = true; moved; ) {
      moved = false;
      for (const r of data.routes) {
        if ((r.vehicle_id === c.v.id || r.driver_id === c.driver.id) && Date.parse(r.planned_start_at) < t + tripMs && t < Date.parse(r.planned_end_at) + unloadMs) {
          t = Date.parse(r.planned_end_at) + unloadMs;
          moved = true;
        }
      }
    }
    return t;
  };
  const trips: PlanTrip[] = [];
  const eps = 1e-6;
  while (queue.some((q) => q.items.length > 0)) {
    const open = crews.filter((c) => c.active);
    const crew = open.sort((a, b) => a.free - b.free)[0];
    if (!crew) break;
    const start = busy(crew, crew.free);
    if (start + tripMs > shiftEnd) {
      crew.active = false;
      continue;
    }
    let left = crew.cap - (trips.some((t) => t.vehicleId === crew.v.id) ? 0 : crew.v.current_load_kg);
    const stops: PlanStop[] = [];
    for (const q of queue) {
      if (q.items.length === 0 || left <= eps) continue;
      if (stops[0] && stops[0].isDemo !== q.s.is_demo) continue;
      const total = q.items.reduce((n, h) => n + h.kg, 0);
      let take = q.items;
      if (total > left + eps) {
        if (stops.length > 0 && total <= crew.cap + eps) break; // keep the street whole in the next trip
        let sum = 0;
        take = [];
        for (const h of q.items) {
          if (sum + h.kg > left + eps) break;
          sum += h.kg;
          take.push(h);
        }
        if (take.length === 0) break;
      }
      const p = priority(q.s, now);
      const kg = take.reduce((n, h) => n + h.kg, 0);
      stops.push({ streetId: q.s.street_id, name: q.s.name, householdIds: take.map((h) => h.id), houses: houseRange(take), households: take.length, kg, urgent: p.urgent, reason: p.reason, isDemo: q.s.is_demo });
      q.items = q.items.slice(take.length);
      left -= kg;
      if (take.length && q.items.length) break; // the street was split: this trip is full
    }
    if (stops.length === 0) {
      crew.active = false;
      continue;
    }
    const kg = stops.reduce((n, x) => n + x.kg, 0);
    let dist: number | null = 0;
    let pos: Point = crew.pos ?? depot;
    for (const st of stops) {
      const street = data.streets.find((x) => x.street_id === st.streetId);
      const leg = street ? km(pos, street) : null;
      dist = dist === null || leg === null ? null : dist + leg;
      if (street) pos = street;
    }
    const toDump = km(pos, dump);
    dist = dist === null || toDump === null ? null : dist + toDump;
    const trip: PlanTrip = { id: newId(), tripNo: trips.length + 1, vehicleId: crew.v.id, driverId: crew.driver.id, start: new Date(start).toISOString(), end: new Date(start + tripMs).toISOString(), stops, kg, capacity: crew.cap, km: dist, fuelL: null };
    trips.push(trip);
    crew.free = start + tripMs + unloadMs;
    crew.pos = dump;
    crew.last = trip;
  }
  const home = km(dump, depot);
  for (const c of crews) if (c.last) c.last.km = c.last.km === null || home === null ? null : c.last.km + home;
  for (const t of trips) {
    const fuel = data.vehicles.find((v) => v.id === t.vehicleId)?.fuel_l_per_100km ?? null;
    t.fuelL = t.km !== null && fuel !== null ? (t.km * fuel) / 100 : null;
  }
  if (trips.some((t) => t.km !== null && t.fuelL === null)) missing.push("Ayrim transportlarning yoqilg‘i sarfi kiritilmagan.");
  const splits = queue.flatMap((q) => {
    const parts = trips.flatMap((t) => t.stops.filter((x) => x.streetId === q.s.street_id).map((x) => ({ tripNo: t.tripNo, houses: x.houses, households: x.households, kg: x.kg })));
    return parts.length > 1 ? [{ streetId: q.s.street_id, name: q.s.name, totalKg: q.total, parts }] : [];
  });
  const unplanned = queue.filter((q) => q.items.length > 0).map((q) => ({ streetId: q.s.street_id, name: q.s.name, households: q.items.length, kg: q.items.reduce((n, h) => n + h.kg, 0) }));
  const sum = (pick: (t: PlanTrip) => number | null) => trips.reduce<number | null>((n, t) => { const x = pick(t); return n === null || x === null ? null : n + x; }, 0);
  return { trips, splits, exceptions, unplanned, missing, baseline: { trips: baselineTrips, km: baselineKm }, planKm: trips.length ? sum((t) => t.km) : null, planFuelL: trips.length ? sum((t) => t.fuelL) : null };
}

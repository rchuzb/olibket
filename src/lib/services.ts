/** Shared labels and rules for special waste orders, tariffs and repeated visits. The database re-checks every rule. */

export const specialWasteTypes: Record<string, string> = { construction: "Qurilish chiqindilari", bulky: "Yirik gabaritli chiqindilar" };
export const specialStatuses: Record<string, string> = {
  submitted: "Buyurtma yuborildi",
  quoted: "Narx taklifi berildi",
  accepted: "Narx qabul qilindi",
  declined: "Narx rad etildi",
  scheduled: "Mashina biriktirildi",
  in_progress: "Bajarilmoqda",
  completed: "Bajarildi",
  cancelled: "Bekor qilindi",
};
/** The happy path shown as a tracker. */
export const specialSteps = ["submitted", "quoted", "accepted", "scheduled", "in_progress", "completed"] as const;
export const orderNo = (n: number) => `MB-${String(n).padStart(5, "0")}`;
export const MAX_ORDER_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type FitVehicle = { display_name: string; operational_status: string; supported_waste: string[]; payload_capacity_kg: number | null; safety_margin_percent: number; current_load_kg: number };
/** Free safe capacity: the safety margin and the load already on board are both taken off. */
export const usableKg = (v: Pick<FitVehicle, "payload_capacity_kg" | "safety_margin_percent" | "current_load_kg">) =>
  v.payload_capacity_kg === null ? null : Math.max(0, Math.round(v.payload_capacity_kg * (1 - v.safety_margin_percent / 100) - v.current_load_kg));
/** Mirrors special_order_action('assign'): null when the vehicle may carry the order, otherwise the reason. */
export function vehicleFit(order: { waste_type: string; est_weight_kg: number }, v: FitVehicle): string | null {
  if (v.operational_status === "broken") return "Nosoz";
  if (!v.supported_waste.includes(order.waste_type)) return "Bu turdagi chiqindiga mo‘ljallanmagan";
  const cap = usableKg(v);
  if (cap === null) return "Sig‘imi kiritilmagan";
  if (order.est_weight_kg > cap) return `Bo‘sh xavfsiz sig‘imi ${cap} kg — buyurtma og‘irroq`;
  return null;
}

export const tariffCategories: Record<string, string> = {
  household_person_month: "Aholi (xonadonlar)",
  legal_entity_tonne: "Yuridik shaxslar",
  sanitation_delivery_tonne: "Sanitar tozalash korxonasining tashib yetkazishi",
  landfill_tonne: "Poligon xizmatlari",
  special_waste_tonne: "Maxsus (qurilish va yirik) chiqindi",
};
export type Tariff = { id: string; region: string; category: string; amount_uzs: number; unit: string; vat_included: boolean; decision_number: string; decision_date: string; effective_from: string; effective_to: string | null };
/** The tariff in force on a given day (YYYY-MM-DD): latest start date that is not after it and has not ended. */
export function tariffOn<T extends Pick<Tariff, "category" | "effective_from" | "effective_to">>(tariffs: T[], category: string, day: string): T | null {
  return tariffs
    .filter((t) => t.category === category && t.effective_from <= day && (t.effective_to === null || t.effective_to >= day))
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0] ?? null;
}
export const householdMonthly = (persons: number, perPerson: number) => Math.round(persons * perPerson);
export const tonnageCost = (kg: number, perTonne: number) => Math.round((kg / 1000) * perTonne);

export type RepeatClass = "necessary" | "avoidable";
/** cls null means the dispatcher must classify the visit. Mirrors record_repeat_visit. */
export const repeatReasons: Record<string, { label: string; cls: RepeatClass | null }> = {
  capacity_full: { label: "Mashina to‘lib qolgan (sig‘im)", cls: "necessary" },
  mandatory_deadline: { label: "Majburiy muddat yetgan", cls: "necessary" },
  breakdown: { label: "Mashina nosozligi", cls: "necessary" },
  special_order: { label: "Maxsus buyurtma", cls: "necessary" },
  access_blocked: { label: "Ko‘chaga kirib bo‘lmagan", cls: "necessary" },
  missed_household: { label: "Xonadon o‘tkazib yuborilgan", cls: "avoidable" },
  late_request: { label: "Kech tushgan so‘rov", cls: "avoidable" },
  planning_error: { label: "Rejalashtirish xatosi", cls: "avoidable" },
  not_presented: { label: "Chiqindi vaqtida chiqarilmagan", cls: "avoidable" },
  other: { label: "Boshqa sabab", cls: null },
};
export const repeatClassLabel: Record<RepeatClass, string> = { necessary: "Zarur qatnov", avoidable: "Oldini olish mumkin edi" };
export function repeatSummary(rows: { classification: string; extra_km: number | null; extra_minutes: number | null }[]) {
  const of = (c: RepeatClass) => rows.filter((r) => r.classification === c);
  const km = (list: typeof rows) => list.reduce((a, r) => a + (r.extra_km ?? 0), 0);
  const necessary = of("necessary"), avoidable = of("avoidable");
  return {
    total: rows.length,
    necessary: necessary.length,
    avoidable: avoidable.length,
    totalKm: km(rows),
    necessaryKm: km(necessary),
    avoidableKm: km(avoidable),
    avoidableMinutes: avoidable.reduce((a, r) => a + (r.extra_minutes ?? 0), 0),
    /** Visits with no distance entered: totals understate them. */
    withoutKm: rows.filter((r) => r.extra_km === null).length,
  };
}

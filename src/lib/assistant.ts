import { assistantAnswer, efficiency, efficiencySchema, planDay, usableCapacity, type CopilotDataset } from "./copilot";
import { contractStatuses, applicationNo } from "./business";
import { orderNo, repeatSummary, specialStatuses, specialWasteTypes } from "./services";

/**
 * The assistant's tools. The language model only chooses which tools to run; every figure below is
 * computed here from rows the signed-in dispatcher is allowed to read. No tool changes data:
 * operational changes are offered as a link to the screen where a person approves them.
 */
export const ASSISTANT_TOOLS = ["route_planning", "vehicle_availability", "breakdowns", "savings", "deadlines", "special_orders", "business_contracts"] as const;
export type AssistantTool = (typeof ASSISTANT_TOOLS)[number];
export const toolLabels: Record<AssistantTool, string> = {
  route_planning: "Reys rejasi",
  vehicle_availability: "Transport holati",
  breakdowns: "Nosozliklar",
  savings: "Tejam va takroriy qatnovlar",
  deadlines: "Muddatlar",
  special_orders: "Maxsus buyurtmalar",
  business_contracts: "Biznes shartnomalar",
};
export const toolDescriptions: Record<AssistantTool, string> = {
  route_planning: "Plan today's trips, which streets to combine or split, what to schedule next",
  vehicle_availability: "Which vehicles are free, broken, their capacity, load and mahallas",
  breakdowns: "Open vehicle breakdowns and what remains unserved",
  savings: "Fuel, distance or cost savings, efficiency reports, repeated trips",
  deadlines: "Overdue or urgent streets and mandatory service deadlines",
  special_orders: "Construction and bulky waste orders: quotes, acceptance, vehicle assignment",
  business_contracts: "Business customers, contract applications, drafts and signing",
};
export type AssistantAction = { label: string; to: "/ai-dispetcher" | "/maxsus-buyurtmalar" | "/biznes-mijozlar" | "/hisobotlar"; view?: string };
export type AssistantSection = { tool: AssistantTool; title: string; text: string; action: AssistantAction | null };
export type AssistantData = {
  dataset: CopilotDataset;
  orders: { order_number: number; status: string; waste_type: string; est_weight_kg: number; quote_uzs: number | null }[];
  applications: { application_number: number; status: string; business: string }[];
  reports: { title: string; basis: string; inputs: unknown }[];
  repeats: { classification: string; extra_km: number | null; extra_minutes: number | null }[];
  now: number;
};

/** Used when the language model is unavailable or its allowance is spent. */
export function fallbackTools(question: string): AssistantTool[] {
  const q = question.toLowerCase();
  const hits: AssistantTool[] = [];
  if (/qurilish|yirik|gabarit|maxsus|buyurtma|строит|крупн|заказ/.test(q)) hits.push("special_orders");
  if (/shartnoma|biznes|mchj|yatt|tashkilot|договор|бизнес/.test(q)) hits.push("business_contracts");
  if (/buz|nosoz|полом|слом/.test(q)) hits.push("breakdowns");
  if (/teja|yoqilg|takror|samarador|эконом|топлив|повтор/.test(q)) hits.push("savings");
  if (/muddat|kechik|срок|просроч/.test(q)) hits.push("deadlines");
  if (/mashina|transport|sig‘im|sig'im|bo‘sh|машин|транспорт/.test(q)) hits.push("vehicle_availability");
  return hits.length ? hits.slice(0, 3) : ["route_planning"];
}

const n = (x: number) => new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 1 }).format(x);
const count = <T,>(rows: T[], key: (r: T) => string) => rows.reduce<Record<string, number>>((a, r) => ({ ...a, [key(r)]: (a[key(r)] ?? 0) + 1 }), {});

export function runTool(tool: AssistantTool, d: AssistantData): AssistantSection {
  const title = toolLabels[tool];
  if (tool === "route_planning") {
    const plan = planDay(d.dataset, { start: new Date(d.now + 3600_000).toISOString(), now: d.now });
    const lines = plan.trips.map((t) => `Reys ${t.tripNo}: ${t.stops.map((s) => s.name).join(" → ")} — ${n(t.kg)} / ${n(t.capacity)} kg`);
    if (plan.splits.length) lines.push(`Bo‘linadigan ko‘chalar: ${plan.splits.map((s) => `${s.name} (${s.parts.length} reys)`).join(", ")}.`);
    if (plan.unplanned.length) lines.push(`Rejaga sig‘magan: ${plan.unplanned.map((u) => u.name).join(", ")}.`);
    lines.push(...plan.missing);
    return { tool, title, text: plan.trips.length ? `Taklif etilayotgan reja (hali saqlanmagan):\n${lines.join("\n")}` : ["Hozir yangi reys talab qiladigan ko‘cha aniqlanmadi.", ...plan.missing].join("\n"), action: plan.trips.length ? { label: "Rejani ko‘rib chiqish va tasdiqlash", to: "/ai-dispetcher", view: "planner" } : null };
  }
  if (tool === "vehicle_availability") {
    const text = d.dataset.vehicles.map((v) => {
      const cap = usableCapacity(v);
      const state = v.operational_status === "broken" ? "nosoz" : v.operational_status === "assigned" ? "reysda" : "bo‘sh";
      return `${v.display_name}${v.is_demo ? " [DEMO]" : ""}: ${state}; ${cap === null ? "sig‘imi kiritilmagan" : `bo‘sh sig‘im ${n(Math.max(0, cap))} kg`}; ${v.supported_waste.join(", ")}; ${v.assigned_mahallas.length ? `mahallalar: ${v.assigned_mahallas.join(", ")}` : "mahalla biriktirilmagan"}`;
    }).join("\n");
    return { tool, title, text: text || "Transport kiritilmagan.", action: { label: "Transport bo‘limini ochish", to: "/ai-dispetcher", view: "fleet" } };
  }
  if (tool === "breakdowns") {
    const open = d.dataset.incidents.some((i) => i.status === "pending");
    return { tool, title, text: assistantAnswer("breakdowns", d.dataset), action: open ? { label: "Zaxira transportni tasdiqlash", to: "/ai-dispetcher", view: "incidents" } : null };
  }
  if (tool === "deadlines") return { tool, title, text: assistantAnswer("deadlines", d.dataset), action: { label: "Kunlik rejada ko‘rish", to: "/ai-dispetcher", view: "planner" } };
  if (tool === "savings") {
    const lines = d.reports.slice(0, 3).flatMap((r) => {
      const parsed = efficiencySchema.safeParse(r.inputs);
      if (!parsed.success) return [];
      const e = efficiency(parsed.data);
      const basis = r.basis === "measured" ? "haqiqiy o‘lchov" : r.basis === "demo" ? "DEMO" : "prognoz";
      return [`${r.title} (${basis}): qatnovlar farqi ${e.savedTrips === null ? "—" : n(e.savedTrips)}, masofa farqi ${e.savedKm === null ? "—" : `${n(e.savedKm)} km`}, yoqilg‘i ${e.fuelSavings === null ? "ma’lumot yetarli emas" : `${n(e.fuelSavings)} so‘m`}`];
    });
    const s = repeatSummary(d.repeats);
    lines.push(s.total ? `So‘nggi 30 kunda qayd etilgan takroriy qatnovlar: ${s.total} ta — ${s.necessary} ta zarur, ${s.avoidable} ta oldini olish mumkin edi (${n(s.avoidableKm)} km).` : "So‘nggi 30 kunda takroriy qatnov qayd etilmagan.");
    if (lines.length === 1) lines.unshift("Saqlangan iqtisodiy hisobot yo‘q — tasdiqlangan tejam ko‘rsatilmaydi.");
    return { tool, title, text: lines.join("\n"), action: { label: "Hisobotlarni ochish", to: "/hisobotlar" } };
  }
  if (tool === "special_orders") {
    const by = count(d.orders, (o) => o.status);
    const waiting = d.orders.filter((o) => o.status === "submitted" || o.status === "accepted");
    const lines = [d.orders.length ? Object.entries(by).map(([s, c]) => `${specialStatuses[s] ?? s}: ${c}`).join("; ") : "Maxsus buyurtma yo‘q."];
    lines.push(...waiting.slice(0, 6).map((o) => `${orderNo(o.order_number)} — ${specialWasteTypes[o.waste_type] ?? o.waste_type}, ${n(o.est_weight_kg)} kg: ${o.status === "submitted" ? "narx taklifi kutilmoqda" : "mos mashina biriktirish kerak"}`));
    return { tool, title, text: lines.join("\n"), action: waiting.length ? { label: "Narx taklifi / mashina biriktirish", to: "/maxsus-buyurtmalar" } : null };
  }
  const by = count(d.applications, (a) => a.status);
  const waiting = d.applications.filter((a) => ["submitted", "in_review", "awaiting_signature"].includes(a.status));
  const lines = [d.applications.length ? Object.entries(by).map(([s, c]) => `${contractStatuses[s] ?? s}: ${c}`).join("; ") : "Shartnoma arizasi yo‘q."];
  lines.push(...waiting.slice(0, 6).map((a) => `${applicationNo(a.application_number)} — ${a.business}: ${contractStatuses[a.status] ?? a.status}`));
  return { tool, title, text: lines.join("\n"), action: waiting.length ? { label: "Arizalarni ko‘rib chiqish", to: "/biznes-mijozlar" } : null };
}

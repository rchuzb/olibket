import { describe, expect, it } from "vitest";
import { fallbackTools, runTool, type AssistantData } from "@/lib/assistant";

const settings = { one_bag_min: 1, one_bag_max: 5, two_three_min: 5, two_three_max: 15, more_min: 15, more_max: 40, unrequested_household_kg: 3 };
const base = (over: Partial<AssistantData> = {}): AssistantData => ({
  dataset: { streets: [], vehicles: [], drivers: [], routes: [], recommendations: [], incidents: [], settings, organization: null } as unknown as AssistantData["dataset"],
  orders: [], applications: [], reports: [], repeats: [], now: Date.parse("2026-12-15T05:00:00Z"), ...over,
});

describe("assistant tools", () => {
  it("routes questions to tools without a language model", () => {
    expect(fallbackTools("Qurilish chiqindisi buyurtmalari qanday?")).toContain("special_orders");
    expect(fallbackTools("MChJ shartnomasi tayyormi?")).toContain("business_contracts");
    expect(fallbackTools("Qaysi mashina nosoz?")).toEqual(expect.arrayContaining(["breakdowns", "vehicle_availability"]));
    expect(fallbackTools("Bugun nima qilamiz?")).toEqual(["route_planning"]);
  });
  it("lists special orders that wait for staff and offers the approval screen, never an executed change", () => {
    const s = runTool("special_orders", base({ orders: [
      { order_number: 1, status: "submitted", waste_type: "construction", est_weight_kg: 900, quote_uzs: null },
      { order_number: 2, status: "accepted", waste_type: "bulky", est_weight_kg: 200, quote_uzs: 150000 },
      { order_number: 3, status: "completed", waste_type: "bulky", est_weight_kg: 100, quote_uzs: 90000 },
    ] }));
    expect(s.text).toContain("MB-00001");
    expect(s.text).toContain("narx taklifi kutilmoqda");
    expect(s.text).toContain("MB-00002");
    expect(s.text).not.toContain("MB-00003");
    expect(s.action?.to).toBe("/maxsus-buyurtmalar");
  });
  it("reports no confirmed savings when nothing was saved", () => {
    const s = runTool("savings", base());
    expect(s.text).toContain("tasdiqlangan tejam ko‘rsatilmaydi");
    expect(s.text).toContain("takroriy qatnov qayd etilmagan");
  });
  it("separates necessary from avoidable repeated trips", () => {
    const s = runTool("savings", base({ repeats: [{ classification: "necessary", extra_km: 10, extra_minutes: 30 }, { classification: "avoidable", extra_km: 6, extra_minutes: 20 }] }));
    expect(s.text).toContain("1 ta zarur, 1 ta oldini olish mumkin edi (6 km)");
  });
  it("summarises contract applications waiting for staff", () => {
    const s = runTool("business_contracts", base({ applications: [{ application_number: 4, status: "submitted", business: "Savdo MChJ" }] }));
    expect(s.text).toContain("SH-00004 — Savdo MChJ");
    expect(s.action?.to).toBe("/biznes-mijozlar");
  });
});

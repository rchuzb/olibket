import { describe, expect, it } from "vitest";
import { contractDocument, contractReady, type ContractInput } from "@/lib/contract";

const input = (status: string, over: Partial<ContractInput["application"]> = {}): ContractInput => ({
  provider: { name: "Namuna tozalik", is_demo: false },
  business: { name: "Savdo MChJ", org_type: "mchj", stir: "123456789", legal_address: "Jizzax sh., 1-uy", representative: "A. Vakil", phone: "+998 90 000 00 00", email: null },
  application: { application_number: 7, status, waste_category: "packaging", frequency: "weekly", est_weight_kg: 500, service_address: "Bog‘ ko‘chasi, 12", tariff_uzs_per_tonne: 140000, start_date: "2027-01-01", duration_months: 12, signing_record: null, ...over },
  tariffBasis: null,
  generatedOn: "2026-12-15",
});
const text = (d: ReturnType<typeof contractDocument>) => [d.banner, ...d.blocks.map((b) => `${b.label ?? ""} ${b.text}`)].join("\n");

describe("contract documents", () => {
  it("labels every unsigned contract as a draft", () => {
    for (const status of ["draft", "awaiting_signature"]) {
      const d = contractDocument(input(status));
      expect(d.draft).toBe(true);
      expect(d.banner).toContain("LOYIHA");
      expect(d.banner).toContain("IMZOLANMAGAN");
      expect(d.fileName).toContain("loyiha");
    }
  });
  it("shows the signing record instead of the draft label once active", () => {
    const d = contractDocument(input("active", { signing_record: "№12, 2027-01-05" }));
    expect(d.draft).toBe(false);
    expect(d.banner).toContain("№12, 2027-01-05");
    expect(d.banner).not.toContain("LOYIHA");
  });
  it("carries the customer, tariff, term and estimated charge", () => {
    const body = text(contractDocument(input("draft")));
    expect(body).toContain("Savdo MChJ");
    expect(body).toContain("123456789");
    expect(body).toContain("140 000 so‘m (QQSsiz)");
    expect(body).toContain("70 000 so‘m");
    expect(body).toContain("2027-01-01");
    expect(body).toContain("12 oy");
  });
  it("is offered only after staff set a tariff", () => {
    expect(contractReady({ status: "draft", tariff_uzs_per_tonne: 140000 })).toBe(true);
    expect(contractReady({ status: "submitted", tariff_uzs_per_tonne: null })).toBe(false);
    expect(contractReady({ status: "cancelled", tariff_uzs_per_tonne: 140000 })).toBe(false);
  });
});

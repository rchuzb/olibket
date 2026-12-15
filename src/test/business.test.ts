import { describe, expect, it } from "vitest";
import { applicationNo, contractStatuses, nextContractStatuses, validStir } from "@/lib/business";

describe("Business contract rules", () => {
  it("accepts a 9-digit STIR or 14-digit JSHSHIR only", () => {
    expect(validStir("123456789")).toBe(true);
    expect(validStir("12345678901234")).toBe(true);
    for (const bad of ["12345678", "1234567890", "12345678a", ""]) expect(validStir(bad)).toBe(false);
  });
  it("only reaches an active contract through draft and awaiting signature", () => {
    expect(nextContractStatuses["submitted"]).not.toContain("active");
    expect(nextContractStatuses["in_review"]).not.toContain("active");
    expect(nextContractStatuses["draft"]).not.toContain("active");
    expect(nextContractStatuses["awaiting_signature"]).toContain("active");
    for (const list of Object.values(nextContractStatuses)) for (const s of list) expect(contractStatuses[s]).toBeTruthy();
  });
  it("formats application numbers", () => expect(applicationNo(7)).toBe("SH-00007"));
});

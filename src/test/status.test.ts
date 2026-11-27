import { describe, expect, it } from "vitest";
import { deriveStatus } from "@/components/olib/StatusBadge";

describe("household status", () => {
  it("an active request is red", () => {
    expect(deriveStatus({ activeRequestStatus: "open", latestEventResponse: "confirmed", hasOpenDispute: false })).toBe("red");
  });
  it("driver-recorded collection awaiting household is yellow", () => {
    expect(deriveStatus({ activeRequestStatus: "awaiting_confirmation", latestEventResponse: "pending", hasOpenDispute: false })).toBe("yellow");
  });
  it("only explicit household confirmation is green", () => {
    expect(deriveStatus({ activeRequestStatus: null, latestEventResponse: "confirmed", hasOpenDispute: false })).toBe("green");
  });
  it("no_response is not green", () => {
    expect(deriveStatus({ activeRequestStatus: null, latestEventResponse: "no_response", hasOpenDispute: false })).toBe("gray");
  });
  it("a dispute is shown separately, never as confirmed", () => {
    expect(deriveStatus({ activeRequestStatus: null, latestEventResponse: "disputed", hasOpenDispute: true })).toBe("disputed");
  });
});

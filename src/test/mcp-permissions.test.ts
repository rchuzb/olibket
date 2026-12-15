import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToolContext } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "@/lib/mcp/supabase";
import routes from "@/lib/mcp/tools/list-routes";
import requests from "@/lib/mcp/tools/list-requests";
import summary from "@/lib/mcp/tools/dispatcher-summary";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
function caller(role: string) {
  return new ToolContext({
    type: "oauth",
    principal: { claims: { sub: role, client_id: "test-client" }, issuer: "https://auth.example", resource: "https://app.example/mcp", acceptedAudiences: ["authenticated"], scopes: [], sub: role, clientId: "test-client" },
    bearer: { token: `${role}-test-bearer` },
  });
}
beforeEach(() => {
  mocks.createClient.mockReset();
  vi.stubEnv("SUPABASE_URL", "https://cloud.example");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
});
afterEach(() => vi.unstubAllEnvs());

describe("MCP caller boundary", () => {
  it("refuses a missing bearer rather than querying anonymously", () => {
    expect(() => supabaseForUser(new ToolContext(undefined))).toThrow("verified OAuth");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
  it("constructs a separate caller-scoped client for every role", () => {
    for (const role of ["household", "driver", "dispatcher"]) {
      supabaseForUser(caller(role));
      expect(mocks.createClient).toHaveBeenLastCalledWith("https://cloud.example", "sb_publishable_test", {
        global: { headers: { Authorization: `Bearer ${role}-test-bearer` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    expect(mocks.createClient).toHaveBeenCalledTimes(3);
  });
  it.each([routes, requests])("keeps lists bounded, read-only, and caller-scoped: $name", async tool => {
    const query = { select: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), lt: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), data: [], error: null };
    const from = vi.fn().mockReturnValue(query);
    mocks.createClient.mockReturnValue({ from });
    const ctx = caller("household");
    const cursor = "79a9fa37-9724-4ef4-b3af-9b49ce794552";
    const result = await tool.handler({ before_id: cursor }, ctx);
    expect(from).toHaveBeenCalledWith(tool.name === "list_routes" ? "routes" : "waste_requests");
    expect(query.limit).toHaveBeenCalledWith(50);
    expect(query.order).toHaveBeenCalledWith("id", { ascending: false });
    expect(query.lt).toHaveBeenCalledWith("id", cursor);
    expect(query.abortSignal).toHaveBeenCalledWith(ctx.signal);
    expect(result.isError).not.toBe(true);
    expect(tool.annotations?.readOnlyHint).toBe(true);
    expect(JSON.stringify(result)).not.toContain("household-test-bearer");
  });
  it("passes summary authorization to the caller-scoped dispatcher RPC", async () => {
    const abortSignal = vi.fn().mockResolvedValue({ data: null, error: { message: "private detail" } });
    const rpc = vi.fn().mockReturnValue({ abortSignal });
    mocks.createClient.mockReturnValue({ rpc });
    await expect(summary.handler({}, caller("driver"))).rejects.toThrow("requires a dispatcher account");
    expect(rpc).toHaveBeenCalledWith("dispatcher_summary");
    expect(mocks.createClient.mock.calls[0]?.[2]).toMatchObject({ global: { headers: { Authorization: "Bearer driver-test-bearer" } } });
    expect(summary.annotations?.readOnlyHint).toBe(true);
  });
  it.each([routes, requests])("does not expose database failures or retry anonymously: $name", async tool => {
    const query = { select: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), abortSignal: vi.fn().mockReturnThis(), data: null, error: { message: "PRIVATE_DATABASE_DETAIL" } };
    mocks.createClient.mockReturnValue({ from: vi.fn().mockReturnValue(query) });
    await expect(tool.handler({ before_id: undefined }, caller("household"))).rejects.toThrow("could not be read");
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
  });
});

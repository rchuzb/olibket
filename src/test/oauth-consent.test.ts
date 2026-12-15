import { describe, expect, it, vi } from "vitest";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { authorizationRedirect, decideAuthorization } from "@/lib/oauth-consent";
describe("OAuth account return boundary", () => {
  it("preserves local consent parameters and fragments", () => {
    expect(oauthReturnPath("/.lovable/oauth/consent?authorization_id=abc#review")).toBe("/.lovable/oauth/consent?authorization_id=abc#review");
  });
  it.each(["//outside.invalid", "/\\outside.invalid", "/a\n", "https://outside.invalid", null])("rejects unsafe return %s", value => expect(oauthReturnPath(value)).toBe("/"));
});
describe("OAuth consent decisions", () => {
  const success = { data: { redirect_url: "https://client.example/callback?code=test" }, error: null };
  it.each([true, false])("uses the chosen provider decision: %s", async approve => {
    const oauth = { approveAuthorization: vi.fn().mockResolvedValue(success), denyAuthorization: vi.fn().mockResolvedValue(success) };
    expect(await decideAuthorization(oauth, "auth-id", approve)).toBe(success.data.redirect_url);
    expect(approve ? oauth.approveAuthorization : oauth.denyAuthorization).toHaveBeenCalledWith("auth-id");
    expect(approve ? oauth.denyAuthorization : oauth.approveAuthorization).not.toHaveBeenCalled();
  });
  it.each([true, false])("does not report provider failure as successful: %s", async approve => {
    const fail = vi.fn().mockResolvedValue({ data: null, error: { message: "provider failure" } });
    await expect(decideAuthorization({ approveAuthorization: fail, denyAuthorization: fail }, "id", approve)).rejects.toThrow("saqlanmadi");
  });
  it("refuses missing authorizations and redirects", async () => {
    const fail = vi.fn().mockResolvedValue({ data: {}, error: null });
    const oauth = { approveAuthorization: fail, denyAuthorization: fail };
    await expect(decideAuthorization(oauth, "", true)).rejects.toThrow("topilmadi");
    expect(fail).not.toHaveBeenCalled();
    await expect(decideAuthorization(oauth, "id", true)).rejects.toThrow("Qaytish manzili");
  });
  it("handles already-authorized callbacks and blocks unsafe schemes", () => {
    expect(authorizationRedirect({ redirect_to: "http://127.0.0.1:8000/callback" })).toBe("http://127.0.0.1:8000/callback");
    expect(() => authorizationRedirect({ redirect_url: "javascript:alert(1)" })).toThrow();
  });
});
type OAuthResult = { data: { redirect_url?: string; redirect_to?: string } | null; error: { message: string } | null };
type OAuthDecisions = {
  approveAuthorization: (id: string) => Promise<OAuthResult>;
  denyAuthorization: (id: string) => Promise<OAuthResult>;
};
export function authorizationRedirect(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const value = "redirect_url" in data ? data.redirect_url : "redirect_to" in data ? data.redirect_to : undefined;
  if (!value) return null;
  if (typeof value !== "string") throw new Error("Ulanish manzili yaroqsiz. Qayta urinib ko‘ring.");
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return value;
  } catch { /* The provider must return an absolute callback URL. */ }
  throw new Error("Ulanish manzili yaroqsiz. Qayta urinib ko‘ring.");
}
export async function decideAuthorization(oauth: OAuthDecisions, id: string, approve: boolean): Promise<string> {
  if (!id) throw new Error("Ulanish so‘rovi topilmadi.");
  const result = approve ? await oauth.approveAuthorization(id) : await oauth.denyAuthorization(id);
  if (result.error) throw new Error("Ulanish qarori saqlanmadi. Qayta urinib ko‘ring.");
  const target = authorizationRedirect(result.data);
  if (!target) throw new Error("Qaytish manzili topilmadi. Ulanishni qaytadan boshlang.");
  return target;
}
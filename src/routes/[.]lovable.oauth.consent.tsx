import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { authorizationRedirect, decideAuthorization } from "@/lib/oauth-consent";

export const Route = createFileRoute("/.lovable/oauth/consent")({
  staticData: { sitemap: false },
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "" }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("Ulanish so‘rovi topilmadi. Yordamchingizdan ulanishni qaytadan boshlang.");
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error("Hisobni tekshirib bo‘lmadi. Qayta urinib ko‘ring.");
    if (!data.session) throw redirect({ to: "/kirish", search: { next: location.pathname + location.searchStr + location.hash } });
  },
  loaderDeps: ({ search }) => ({ id: search.authorization_id }),
  loader: async ({ deps }) => {
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(deps.id);
    if (error || !data) throw new Error("Ulanish so‘rovi yaroqsiz yoki muddati tugagan. Yordamchingizdan qayta boshlang.");
    const target = authorizationRedirect(data);
    if (target && !("client" in data)) throw redirect({ href: target });
    const { data: session } = await supabase.auth.getSession();
    return { details: data, email: session.session?.user.email ?? "" };
  },
  head: () => ({ meta: [
    { title: "OlibKet — Yordamchini ulash" },
    { name: "description", content: "Yordamchi uchun hisobingizga ruxsat berishni ko‘rib chiqing." },
    { property: "og:title", content: "OlibKet — Yordamchini ulash" },
    { property: "og:description", content: "Hisob ruxsatlarini xavfsiz boshqarish." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  pendingComponent: () => <main className="p-8" role="status">Ulanish tekshirilmoqda…</main>,
  errorComponent: ({ error }) => <main className="mx-auto my-16 max-w-lg space-y-4 rounded-xl border bg-card p-6"><h1 className="text-xl font-bold">Ulanishni davom ettirib bo‘lmadi</h1><p role="alert">{error instanceof Error ? error.message : "Qayta urinib ko‘ring."}</p><Button asChild variant="outline"><Link to="/kirish">Kirishga qaytish</Link></Button></main>,
  component: Consent,
});

function Consent() {
  const { details, email } = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deciding = useRef(false);
  if (!("client" in details)) return <main role="status">Qaytish manzili tayyorlanmoqda…</main>;
  const name = details.client.name || "Yordamchi";
  async function decide(approve: boolean) {
    if (deciding.current) return;
    deciding.current = true;
    setBusy(true); setError(null);
    try {
      const target = await decideAuthorization(supabase.auth.oauth, authorization_id, approve);
      window.location.assign(target);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Ulanish qarori saqlanmadi. Qayta urinib ko‘ring.");
      deciding.current = false; setBusy(false);
    }
  }
  return <main className="mx-auto my-16 max-w-lg space-y-5 rounded-2xl border bg-card p-6 shadow-sm">
    <h1 className="text-2xl font-bold">{name} — OlibKet hisobiga ulash</h1>
    <p className="text-sm text-muted-foreground">Hisob: {email}</p>
    <p>{name} OlibKet vositalarini sizning nomingizdan ishlatishi mumkin.</p>
    <p className="break-all text-sm">Qaytish manzili: {details.redirect_uri}</p>
    <section className="space-y-2 rounded-lg bg-muted p-4"><h2 className="font-semibold">Beriladigan ruxsatlar</h2>
      <ul className="list-inside list-disc text-sm">
        {details.scope.split(" ").filter(Boolean).map((scope) => <li key={scope}>{scope === "openid" || scope === "profile" ? "Asosiy profil" : scope === "email" ? "Email manzili" : `Qo‘shimcha ruxsat: ${scope}`}</li>)}
        <li>Ruxsat etilgan reys va so‘rovlarni o‘qish</li><li>Dispetcher bo‘lsangiz, umumiy ko‘rsatkichlarni o‘qish</li>
      </ul>
    </section>
    <p className="text-sm text-muted-foreground">Mavjud hisob ruxsatlari saqlanadi. Yordamchi reys belgilamaydi, ma’lumotni o‘zgartirmaydi yoki to‘lov qilmaydi.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex gap-3"><Button disabled={busy} onClick={() => decide(true)}>Ruxsat berish</Button><Button variant="outline" disabled={busy} onClick={() => decide(false)}>Ulanishni bekor qilish</Button></div>
  </main>;
}
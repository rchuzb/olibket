import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Home, Loader2, Route as RouteIcon, Truck, LayoutDashboard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/olib/Logo";
import { homeFor, useMe } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { oauthReturnPath } from "@/lib/oauth-return-path";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s["next"] === "string" ? { next: oauthReturnPath(s["next"]) } : {},
  head: () => ({
    meta: [
      { title: "OlibKet — Kirish" },
      { name: "description", content: "OlibKet: chiqindi olib ketishni xonadon, dispetcher va haydovchi o‘rtasida aniq muvofiqlashtirish." },
      { property: "og:title", content: "OlibKet — Toza ko‘cha. Aniq xizmat." },
      { property: "og:description", content: "Chiqindi olib ketishni muvofiqlashtirish xizmati." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const DEMO_PASSWORD = "OlibKet-demo-2026";
const demo = [
  { email: "uy7@olibket.demo", label: "Xonadon (7-uy)", Icon: Home },
  { email: "dispetcher@olibket.demo", label: "Dispetcher", Icon: LayoutDashboard },
  { email: "haydovchi@olibket.demo", label: "Haydovchi", Icon: Truck },
];

function Index() {
  const { next } = Route.useSearch();
  const { session, me, loading } = useMe();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (session && me) {
      if (next && next !== "/") {
        navigate({ href: next, replace: true });
        return;
      }
      const to = homeFor(me.roles);
      if (to !== "/") navigate({ to });
    }
  }, [session, me, navigate, next]);

  const signIn = async (e: string, p: string) => {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
    setBusy(false);
    if (error) setErr(error.message === "Invalid login credentials" ? "Email yoki parol noto‘g‘ri" : errorMessage(error));
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <div className="flex flex-col justify-center">
          <div className="flex items-center gap-3 text-primary">
            <LogoMark className="size-11" />
            <span className="font-display text-3xl font-extrabold text-foreground">OlibKet</span>
          </div>
          <h1 className="mt-8 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Toza ko‘cha.<br /><span className="text-primary">Aniq xizmat.</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground">
            Xonadon chiqindi borligini bildiradi, dispetcher ko‘cha talabini ko‘rib yo‘nalish belgilaydi, haydovchi olib ketganini qayd etadi — xonadon esa tasdiqlaydi yoki e’tiroz bildiradi.
          </p>
          <ol className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              ["1", "Signal", "“Chiqindi bor” tugmasi"],
              ["2", "Jadval", "Ko‘cha talabi bo‘yicha yo‘nalish"],
              ["3", "Tasdiq", "Xonadon xizmatni tasdiqlaydi"],
            ].map(([n, t, d]) => (
              <li key={n} className="rounded-xl border bg-card p-4">
                <span className="grid size-7 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
                <p className="mt-3 font-semibold">{t}</p>
                <p className="text-sm text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-xs text-muted-foreground">
            Bu xakaton uchun namuna (MVP). Rasmiy hisob-kitob tizimini almashtirmaydi.
          </p>
        </div>

        <div className="self-center rounded-2xl border bg-card p-6 shadow-[var(--shadow-card)] sm:p-8">
          {loading ? (
            <div className="grid h-60 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
          ) : session && me && homeFor(me.roles) === "/" ? (
            <div className="text-center">
              <p className="font-semibold">Hisobingizga rol berilmagan</p>
              <p className="mt-2 text-sm text-muted-foreground">Dispetcher sizni xonadonga biriktirishi kerak.</p>
              <Button className="mt-4" variant="outline" onClick={() => supabase.auth.signOut()}>Chiqish</Button>
            </div>
          ) : (
            <>
              <h2 className="font-display text-2xl font-bold">Kirish</h2>
              <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); signIn(email, password); }}>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Parol</Label>
                  <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
                <Button type="submit" className="w-full" size="lg" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />} Kirish
                </Button>
              </form>
              <div className="mt-7 border-t pt-5">
                <p className="text-sm font-semibold">Demo kirish (sintetik ma’lumotlar)</p>
                <p className="mt-1 text-xs text-muted-foreground">Bir vaqtda bir nechta rolni ochish uchun alohida brauzer profillaridan foydalaning. Bir maxfiy seansdagi oynalar hisobni ulashishi mumkin.</p>
                <div className="mt-3 grid gap-2">
                  {demo.map(({ email: e, label, Icon }) => (
                    <Button key={e} variant="outline" className="justify-start" disabled={busy} onClick={() => signIn(e, DEMO_PASSWORD)}>
                      <Icon /> {label} <span className="ml-auto text-xs text-muted-foreground">{e}</span>
                    </Button>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">Barcha demo hisoblar paroli: <code className="rounded bg-muted px-1">{DEMO_PASSWORD}</code>. Boshqa xonadonlar: uy1…uy10@olibket.demo</p>
                <Link to="/yoriqnoma" className="mt-3 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline">
                  <RouteIcon className="size-4" /> Namoyish yo‘riqnomasi
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

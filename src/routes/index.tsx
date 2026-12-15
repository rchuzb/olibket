import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Bot, Briefcase, Home, Loader2, LogIn, Route as RouteIcon, ShieldCheck, Truck, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { LogoMark } from "@/components/olib/Logo";
import { homeFor, useMe } from "@/lib/auth";
import { DEMO_ROLES, setDemoRole, type DemoRole } from "@/lib/demo";
import { startDemoSession } from "@/lib/demo.functions";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "OlibKet — Toza ko‘cha. Aniq xizmat." },
      { name: "description", content: "OlibKet: chiqindi tashish reyslari, transport sig‘imi va xizmat sifatini boshqarish. Namoyishni rol tanlab, ro‘yxatdan o‘tmasdan ko‘ring." },
      { property: "og:title", content: "OlibKet — Toza ko‘cha. Aniq xizmat." },
      { property: "og:description", content: "Rolni tanlang va namoyish muhitiga darhol kiring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

const icons: Record<DemoRole, LucideIcon> = { household: Home, driver: Truck, dispatcher: Bot, business: Briefcase, admin: ShieldCheck };

function Landing() {
  const { session, me, loading } = useMe();
  const navigate = useNavigate();
  const start = useServerFn(startDemoSession);
  const [busy, setBusy] = useState<DemoRole | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const demoActive = !!session && !!me?.org?.is_demo;

  // Staff with a real organisation go straight to their workspace; demo visitors stay to pick or switch a role.
  useEffect(() => {
    if (busy || !session || !me?.org || me.org.is_demo) return;
    const to = homeFor(me.roles);
    if (to !== "/") navigate({ to, replace: true });
  }, [busy, session, me, navigate]);

  const enter = async (role: DemoRole, to: (typeof DEMO_ROLES)[number]["to"]) => {
    setBusy(role);
    setErr(null);
    try {
      if (!demoActive) {
        if (session) await supabase.auth.signOut();
        const tokens = await start();
        const { error } = await supabase.auth.setSession(tokens);
        if (error) throw error;
      }
      setDemoRole(role);
      await navigate({ to });
    } catch {
      setErr("Demo muhitini ochib bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.");
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-primary">
            <LogoMark className="size-10" />
            <span className="font-display text-2xl font-extrabold text-foreground">OlibKet</span>
          </div>
          <Link to="/kirish" className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            <LogIn className="size-4" /> Xodimlar uchun kirish
          </Link>
        </header>

        <div className="mt-10 max-w-3xl">
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Toza ko‘cha. <span className="text-primary">Aniq xizmat.</span>
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Chiqindi tashish reyslari, transport sig‘imi va xizmat sifatini bitta tizimda boshqarish. Rolni tanlang — namoyish muhiti darhol ochiladi, ro‘yxatdan o‘tish shart emas.
          </p>
        </div>

        <section aria-label="Demo rolini tanlang" className="mt-8">
          <h2 className="font-display text-lg font-bold">{demoActive ? "Rolni almashtiring" : "Rolni tanlang"}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DEMO_ROLES.map(({ role, title, description, to }) => {
              const Icon = icons[role];
              return (
                <button
                  key={role}
                  type="button"
                  disabled={loading || busy !== null}
                  onClick={() => enter(role, to)}
                  className="group flex min-h-36 flex-col items-start rounded-2xl border bg-card p-6 text-left shadow-[var(--shadow-card)] transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-70"
                >
                  <span className="grid size-12 place-items-center rounded-xl bg-accent text-primary">
                    {busy === role ? <Loader2 className="size-6 animate-spin" aria-label="Ochilmoqda" /> : <Icon className="size-6" />}
                  </span>
                  <span className="mt-4 font-display text-xl font-bold">{title}</span>
                  <span className="mt-1 text-sm text-muted-foreground">{description}</span>
                </button>
              );
            })}
          </div>
          {err && <p role="alert" className="mt-4 text-sm text-destructive">{err}</p>}
          <p className="mt-5 max-w-3xl rounded-lg bg-status-warn-soft p-3 text-sm text-status-warn">
            DEMO: har bir tashrif uchun alohida, 12 soatlik sun’iy muhit yaratiladi. Undagi barcha ko‘chalar, xonadonlar va transportlar namunaviy. Haqiqiy mijoz ma’lumotlari, to‘lovlar va tashqi xabarnomalar bu muhitda mavjud emas.
          </p>
        </section>

        <footer className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <Link to="/yoriqnoma" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
            <RouteIcon className="size-4" /> Namoyish yo‘riqnomasi
          </Link>
          <span>Xakaton uchun namuna (MVP). Rasmiy hisob-kitob tizimini almashtirmaydi.</span>
        </footer>
      </div>
    </div>
  );
}

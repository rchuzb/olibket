import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { LogOut, WifiOff, Loader2, ShieldAlert, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useMe, type Role } from "@/lib/auth";
import { DEMO_ROLES, demoRoleTitle, setDemoRole, useDemoRole } from "@/lib/demo";
import { LogoMark } from "./Logo";
import { NotificationBell } from "./NotificationBell";
import { cn } from "@/lib/utils";

type NavItem = { to: "/biznes" | "/ai-dispetcher" | "/sozlamalar" | "/uy" | "/bildirishnomalar" | "/hisob" | "/dispetcher" | "/hisobotlar" | "/yoriqnoma" | "/haydovchi"; label: string };
const nav: Record<Role, NavItem[]> = {
  household: [{ to: "/uy", label: "Bosh sahifa" }, { to: "/bildirishnomalar", label: "Bildirishnomalar" }, { to: "/hisob", label: "Hisob" }],
  driver: [{ to: "/haydovchi", label: "Bugungi yo‘nalish" }],
  dispatcher: [{ to: "/dispetcher", label: "Boshqaruv" }, { to: "/yoriqnoma", label: "Namoyish yo‘riqnomasi" }],
  business: [{ to: "/biznes", label: "Biznes kabineti" }],
};
const homeOf: Record<Role, "/uy" | "/haydovchi" | "/dispetcher" | "/biznes"> = { household: "/uy", driver: "/haydovchi", dispatcher: "/dispetcher", business: "/biznes" };

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

export function AppShell({ role, children, wide = false }: { role: Role; children: (ctx: { uid: string; householdIds: string[]; fullName: string }) => ReactNode; wide?: boolean }) {
  const { session, me, loading, error } = useMe();
  const navigate = useNavigate();
  const online = useOnline();
  const demoRole = useDemoRole();
  const isDemo = !!me?.org?.is_demo;
  const leave = async () => { setDemoRole(null); await supabase.auth.signOut(); navigate({ to: "/" }); };

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/" });
  }, [loading, session, navigate]);

  if (loading || !session) {
    return <div className="grid min-h-screen place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" aria-label="Yuklanmoqda" /></div>;
  }
  if (error) return <div className="grid min-h-screen place-items-center p-6 text-center text-destructive">Ma’lumotlarni yuklab bo‘lmadi. Sahifani yangilang.</div>;
  if (me && !me.org) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-md rounded-xl border bg-card p-6 text-center shadow-[var(--shadow-card)]">
          <ShieldAlert className="mx-auto size-8 text-status-warn" />
          <h1 className="mt-3 font-display text-xl font-bold">Sessiya yakunlangan</h1>
          <p className="mt-2 text-sm text-muted-foreground">Demo muhitining 12 soatlik muddati tugagan yoki hisobingiz tashkilotga biriktirilmagan.</p>
          <Button className="mt-4" onClick={leave}>Bosh sahifaga qaytish</Button>
        </div>
      </div>
    );
  }
  const hasRole = me?.roles.includes(role);

  return (
    <div className="min-h-screen bg-background">
      {isDemo && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-status-warn-soft px-4 py-1.5 text-sm text-status-warn">
          <span><strong>DEMO</strong> — sun’iy ma’lumotlar. Rol: {demoRoleTitle(demoRole)}</span>
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-0.5 rounded-md border border-current px-2 py-0.5 font-medium">Rolni almashtirish <ChevronDown className="size-3.5" /></DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="z-[600]">
              {DEMO_ROLES.map((r) => (
                <DropdownMenuItem key={r.role} asChild><Link to={r.to} onClick={() => setDemoRole(r.role)}>{r.title}</Link></DropdownMenuItem>
              ))}
              <DropdownMenuItem asChild><Link to="/">Rol tanlash sahifasi</Link></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <header className="sticky top-0 z-[500] border-b bg-card/95 backdrop-blur">
        <div className={cn("mx-auto flex h-14 items-center gap-3 px-4", wide ? "max-w-7xl" : "max-w-3xl")}>
          <Link to={homeOf[role]} className="flex items-center gap-2 text-primary">
            <LogoMark className="size-7" />
            <span className="font-display text-lg font-bold text-foreground">OlibKet</span>
          </Link>
          {hasRole && role === "dispatcher" && <DispatcherNav className="ml-2 hidden sm:flex" />}
          <nav className={cn("ml-2 hidden gap-1", role !== "dispatcher" && "sm:flex")}>
            {hasRole && role !== "dispatcher" && nav[role].map((n) => (
              <Link key={n.to} to={n.to} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted" activeProps={{ className: "bg-accent text-accent-foreground font-medium" }}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {hasRole && <NotificationBell uid={session.user.id} home={homeOf[role]} />}
            <Button variant="ghost" size="sm" aria-label="Chiqish" onClick={leave}>
              <LogOut /> <span className="hidden sm:inline">Chiqish</span>
            </Button>
          </div>
        </div>
        {hasRole && role === "dispatcher" && <DispatcherNav className="grid grid-cols-3 border-t px-1 py-1 sm:hidden" compact />}
        {hasRole && role !== "dispatcher" && nav[role].length > 1 && (
          <nav className="flex gap-1 overflow-x-auto border-t px-3 py-1.5 sm:hidden">
            {nav[role].map((n) => (
              <Link key={n.to} to={n.to} className="shrink-0 rounded-md px-3 py-1 text-sm text-muted-foreground" activeProps={{ className: "bg-accent text-accent-foreground font-medium" }}>{n.label}</Link>
            ))}
          </nav>
        )}
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 bg-status-warn-soft px-4 py-2 text-sm text-status-warn">
            <WifiOff className="size-4" /> Internet aloqasi yo‘q. Amallar yuborilmaydi — aloqa tiklangach qayta urining.
          </div>
        )}
      </header>
      <main className={cn("mx-auto px-4 py-6", wide ? "max-w-7xl" : "max-w-3xl")}>
        {hasRole ? children({ uid: session.user.id, householdIds: me?.householdIds ?? [], fullName: me?.fullName ?? "" }) : (
          <div className="mx-auto max-w-md rounded-xl border bg-card p-6 text-center shadow-[var(--shadow-card)]">
            <ShieldAlert className="mx-auto size-8 text-status-warn" />
            <h1 className="mt-3 font-display text-xl font-bold">Bu sahifaga ruxsat yo‘q</h1>
            <p className="mt-2 text-sm text-muted-foreground">Hisobingizga bu bo‘lim uchun rol berilmagan.</p>
            <Button asChild className="mt-4"><Link to="/">Bosh sahifa</Link></Button>
          </div>
        )}
      </main>
    </div>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-t pt-4 sm:pt-5">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="font-display text-base font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const DISP_TABS = [["bugun", "Bugun"], ["sorovlar", "So‘rovlar"], ["reyslar", "Reyslar"], ["murojaatlar", "Murojaatlar"]] as const;
/** Single dispatcher navigation: four primary destinations plus "Boshqa" (map, reports, settings, demo). */
function DispatcherNav({ className, compact = false }: { className?: string; compact?: boolean }) {
  const loc = useLocation();
  const { me } = useMe();
  const demoOrg = !!me?.org?.is_demo;
  const raw = (loc.search as Record<string, unknown>)["tab"];
  const tab = loc.pathname === "/dispetcher" ? (typeof raw === "string" ? raw : "bugun") : null;
  const otherActive = tab === "xarita" || tab === "namoyish" || ["/hisobotlar", "/sozlamalar", "/yoriqnoma", "/boshqaruv", "/biznes-mijozlar", "/maxsus-buyurtmalar", "/tariflar", "/mahallalar"].includes(loc.pathname);
  const item = (active: boolean) => cn("rounded-md text-muted-foreground hover:bg-muted", compact ? "px-1 py-1.5 text-center text-xs" : "px-3 py-1.5 text-sm", active && "bg-accent text-accent-foreground font-medium");
  return (
    <nav aria-label="Dispetcher bo‘limlari" className={cn("gap-1", className)}>
      <Link to="/ai-dispetcher" search={{ view: "planner" }} className={item(loc.pathname === "/ai-dispetcher")} aria-current={loc.pathname === "/ai-dispetcher" ? "page" : undefined}>AI</Link>
      {DISP_TABS.map(([v, l]) => (
        <Link key={v} to="/dispetcher" search={{ tab: v }} aria-current={tab === v ? "page" : undefined} className={item(tab === v)}>{l}</Link>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(item(otherActive), "inline-flex items-center justify-center gap-0.5")} aria-current={otherActive ? "page" : undefined}>Boshqa <ChevronDown className="size-3.5" /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[600]">
          <DropdownMenuItem asChild><Link to="/dispetcher" search={{ tab: "xarita" }}>Xarita</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/hisobotlar">Hisobotlar</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/sozlamalar">Sozlamalar</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/maxsus-buyurtmalar">Maxsus chiqindi buyurtmalari</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/biznes-mijozlar">Biznes mijozlar va shartnomalar</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/tariflar">Tariflar</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/mahallalar">Mahallalar</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/boshqaruv">Boshqaruv (administrator)</Link></DropdownMenuItem>
          {!demoOrg && <DropdownMenuItem asChild><Link to="/dispetcher" search={{ tab: "namoyish" }}>Namoyish</Link></DropdownMenuItem>}
          <DropdownMenuItem asChild><Link to="/yoriqnoma">Namoyish yo‘riqnomasi</Link></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

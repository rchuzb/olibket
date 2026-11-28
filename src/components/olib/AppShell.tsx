import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut, WifiOff, Loader2, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useMe, type Role } from "@/lib/auth";
import { LogoMark } from "./Logo";
import { NotificationBell } from "./NotificationBell";
import { cn } from "@/lib/utils";

type NavItem = { to: "/sozlamalar" | "/uy" | "/hisob" | "/dispetcher" | "/hisobotlar" | "/yoriqnoma" | "/haydovchi"; label: string };
const nav: Record<Role, NavItem[]> = {
  household: [{ to: "/uy", label: "Mening uyim" }, { to: "/hisob", label: "Hisob va to‘lovlar" }],
  driver: [{ to: "/haydovchi", label: "Bugungi yo‘nalish" }],
  dispatcher: [{ to: "/dispetcher", label: "Boshqaruv" }, {to:"/sozlamalar",label:"Sozlamalar"}, { to: "/hisobotlar", label: "Hisobotlar" }, { to: "/yoriqnoma", label: "Namoyish yo‘riqnomasi" }],
};
const homeOf: Record<Role, "/uy" | "/haydovchi" | "/dispetcher"> = { household: "/uy", driver: "/haydovchi", dispatcher: "/dispetcher" };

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

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/" });
  }, [loading, session, navigate]);

  if (loading || !session) {
    return <div className="grid min-h-screen place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" aria-label="Yuklanmoqda" /></div>;
  }
  if (error) return <div className="grid min-h-screen place-items-center p-6 text-center text-destructive">Ma’lumotlarni yuklab bo‘lmadi. Sahifani yangilang.</div>;
  const hasRole = me?.roles.includes(role);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-[500] border-b bg-card/95 backdrop-blur">
        <div className={cn("mx-auto flex h-14 items-center gap-3 px-4", wide ? "max-w-7xl" : "max-w-3xl")}>
          <Link to={homeOf[role]} className="flex items-center gap-2 text-primary">
            <LogoMark className="size-7" />
            <span className="font-display text-lg font-bold text-foreground">OlibKet</span>
          </Link>
          <nav className="ml-2 hidden gap-1 sm:flex">
            {hasRole && nav[role].map((n) => (
              <Link key={n.to} to={n.to} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted" activeProps={{ className: "bg-accent text-accent-foreground font-medium" }}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {hasRole && <NotificationBell uid={session.user.id} home={homeOf[role]} />}
            <Button variant="ghost" size="sm" onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/" }); }}>
              <LogOut /> <span className="hidden sm:inline">Chiqish</span>
            </Button>
          </div>
        </div>
        {hasRole && nav[role].length > 1 && (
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

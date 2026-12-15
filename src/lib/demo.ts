import { useSyncExternalStore } from "react";

/** Demo roles a visitor can pick on the landing page. All of them act only inside the visitor's own synthetic organisation. */
export type DemoRole = "household" | "driver" | "dispatcher" | "business" | "admin";
export type DemoHome = "/uy" | "/haydovchi" | "/ai-dispetcher" | "/biznes" | "/boshqaruv";

export const DEMO_ROLES: { role: DemoRole; title: string; description: string; to: DemoHome }[] = [
  { role: "household", title: "Aholi", description: "Xonadon kabinetiga kirish", to: "/uy" },
  { role: "driver", title: "Haydovchi", description: "Haydovchi kabinetiga kirish", to: "/haydovchi" },
  { role: "dispatcher", title: "AI dispetcher", description: "Aqlli boshqaruv paneliga kirish", to: "/ai-dispetcher" },
  { role: "business", title: "Biznes", description: "YATT va MChJ kabinetiga kirish", to: "/biznes" },
  { role: "admin", title: "Administrator", description: "Demo boshqaruv tizimiga kirish", to: "/boshqaruv" },
];

const KEY = "olibket.demoRole";
const listeners = new Set<() => void>();
const isDemoRole = (v: unknown): v is DemoRole => DEMO_ROLES.some((r) => r.role === v);

export function getDemoRole(): DemoRole | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(KEY);
    return isDemoRole(v) ? v : null;
  } catch {
    return null;
  }
}
/** Display preference only: permissions always come from the server-side organisation boundary. */
export function setDemoRole(role: DemoRole | null) {
  try {
    if (role) window.localStorage.setItem(KEY, role);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the role label simply is not remembered */
  }
  listeners.forEach((l) => l());
}
export function useDemoRole(): DemoRole | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getDemoRole,
    () => null,
  );
}
export const demoHome = (role: DemoRole): DemoHome => DEMO_ROLES.find((r) => r.role === role)?.to ?? "/uy";
export const demoRoleTitle = (role: DemoRole | null) => DEMO_ROLES.find((r) => r.role === role)?.title ?? "Demo";

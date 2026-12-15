import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Role = "household" | "driver" | "dispatcher" | "business";
type AuthCtx = { session: Session | null; ready: boolean };
const Ctx = createContext<AuthCtx>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setReady(true);
      if (!s) qc.clear();
    });
    supabase.auth.getSession().then(({ data: d }) => {
      setSession(d.session);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);
  return <Ctx.Provider value={{ session, ready }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}

export function useMe() {
  const { session, ready } = useAuth();
  const uid = session?.user.id;
  const q = useQuery({
    queryKey: ["me", uid],
    enabled: !!uid,
    queryFn: async () => {
      if(!uid) throw new Error("Hisobga kiring");
      const [roles, profile, members, org] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", uid),
        supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle(),
        supabase.from("household_members").select("household_id").eq("user_id", uid),
        supabase.from("organizations").select("id,name,is_demo,expires_at").maybeSingle(),
      ]);
      if (roles.error) throw roles.error;
      return {
        roles: (roles.data ?? []).map((r) => r.role).filter((r): r is Role => r === "household" || r === "driver" || r === "dispatcher" || r === "business"),
        /** null: no organisation, or a demo environment whose 12 hours have passed. */
        org: org.data ?? null,
        fullName: profile.data?.full_name ?? "",
        householdIds: (members.data ?? []).map((m) => m.household_id),
      };
    },
  });
  return { ready, session, uid, me: q.data, loading: !ready || (!!uid && q.isLoading), error: q.error };
}

export function homeFor(roles: Role[]): "/ai-dispetcher" | "/haydovchi" | "/uy" | "/biznes" | "/" {
  if (roles.includes("dispatcher")) return "/ai-dispetcher";
  if (roles.includes("driver")) return "/haydovchi";
  if (roles.includes("household")) return "/uy";
  if (roles.includes("business")) return "/biznes";
  return "/";
}

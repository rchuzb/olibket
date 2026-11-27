import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Subscribe to row changes on tables and invalidate query keys (debounced). Cleans up on unmount. */
export function useRealtimeInvalidate(tables: string[], keys: string[][], enabled = true, filter?: string) {
  const qc = useQueryClient();
  const sig = tables.join(",") + "|" + JSON.stringify(keys) + "|" + (filter ?? "");
  useEffect(() => {
    if (!enabled) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      clearTimeout(t);
      t = setTimeout(() => keys.forEach((k) => qc.invalidateQueries({ queryKey: k })), 250);
    };
    let ch = supabase.channel(`rt-${tables.join("-")}-${Math.random().toString(36).slice(2)}`);
    for (const table of tables) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, fire);
    }
    let subscribedOnce = false;
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        if (subscribedOnce) fire();
        subscribedOnce = true;
      }
    });
    return () => {
      clearTimeout(t);
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, enabled, qc]);
}

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { fmtDateTime,errorMessage } from "@/lib/format";
import { useRealtimeInvalidate } from "./realtime";
import { cn } from "@/lib/utils";

export function useNotifications(uid: string | undefined) {
  useRealtimeInvalidate(["notifications"], [["notifications", uid ?? ""]], !!uid, uid ? `recipient_user_id=eq.${uid}` : undefined);
  return useQuery({
    queryKey: ["notifications", uid ?? ""],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data;
    },
  });
}

export function NotificationBell({ uid, home }: { uid: string; home: "/uy" | "/haydovchi" | "/dispetcher" | "/biznes" }) {
  const qc = useQueryClient();
  const { data = [], isError } = useNotifications(uid);
  const unread = data.filter((n) => !n.read_at).length;
  const [readError,setReadError]=useState<string|null>(null);
  const markAll = async () => {
    const {error}=await supabase.rpc("mark_notifications_read", { p_ids: data.filter(n=>!n.read_at).map(n=>n.id) });
    if(error){setReadError(errorMessage(error));return;}setReadError(null);
    qc.invalidateQueries({ queryKey: ["notifications", uid] });
  };
  const markOne = async (id: string) => {
    const {error}=await supabase.rpc("mark_notifications_read", { p_ids: [id] });
    if(error){setReadError(errorMessage(error));return;}setReadError(null);
    qc.invalidateQueries({ queryKey: ["notifications", uid] });
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Bildirishnomalar, ${unread} ta o‘qilmagan`}>
          <Bell />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid min-w-5 h-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold">Bildirishnomalar</p>
          <Button variant="ghost" size="sm" onClick={markAll} disabled={unread === 0}>
            <CheckCheck /> Hammasini o‘qildi
          </Button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {readError&&<p role="alert" className="p-3 text-sm text-destructive">{readError}</p>}
          {isError && <p className="p-4 text-sm text-destructive">Bildirishnomalarni yuklab bo‘lmadi.</p>}
          {!isError && data.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Hozircha bildirishnoma yo‘q</p>}
          {data.map((n) => (
            <Link key={n.id} to={home} hash={n.related_entity_type === "ticket" || n.related_entity_type === "dispute" ? "murojaatlar" : n.related_entity_type === "collection_event" ? "tasdiqlash" : "reyslar"} onClick={() => !n.read_at && markOne(n.id)}
              className={cn("block border-b px-4 py-3 last:border-0 hover:bg-muted", !n.read_at && "bg-accent/50")}>
              <div className="flex items-start gap-2">
                {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="O‘qilmagan" />}
                <div className="min-w-0">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{fmtDateTime(n.created_at)} · Ilova ichida</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">Telegram ulanmagan — xabarlar faqat ilova ichida.</p>
      </PopoverContent>
    </Popover>
  );
}

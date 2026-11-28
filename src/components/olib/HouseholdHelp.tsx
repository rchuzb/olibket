import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Loader2, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRealtimeInvalidate } from "./realtime";
import { errorMessage, fmtDateTime, friendlyWindow } from "@/lib/format";

const categories: [string, string][] = [
  ["missed_vehicle", "Mashina kelmadi"],
  ["waste_left", "Chiqindi qolib ketdi"],
  ["missing_notice", "Xabar kelmadi"],
  ["other", "Boshqa muammo"],
];
const customerStatus: Record<string, string> = { new: "Yuborildi", in_review: "Ko‘rib chiqilmoqda", follow_up_scheduled: "Ko‘rib chiqilmoqda", resolved: "Hal qilindi" };
export const ticketNo = (n: number) => `OK-${String(n).padStart(6, "0")}`;

type Ev = Tables<"collection_events">;
type Rq = Tables<"waste_requests">;
type Rt = Pick<Tables<"routes">, "id" | "planned_start_at" | "planned_end_at">;

export function useHouseholdTickets(hid: string) {
  const key = ["household-tickets", hid];
  useRealtimeInvalidate(["service_tickets"], [key], true);
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await supabase.from("service_tickets").select("id,ticket_number,category,description,status,latest_update,resolution_note,created_at,updated_at").eq("household_id", hid).order("created_at", { ascending: false });
      if (r.error) throw r.error;
      return r.data;
    },
  });
}

export function HouseholdTicketList({ hid }: { hid: string }) {
  const q = useHouseholdTickets(hid);
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Yuklanmoqda…</p>;
  if (q.isError) return <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>;
  if (!q.data?.length) return <p className="text-sm text-muted-foreground">Murojaatlar yo‘q.</p>;
  return (
    <ul className="divide-y">
      {q.data.map((t) => (
        <li key={t.id} className="py-3 text-sm">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="min-w-0 font-semibold">{ticketNo(t.ticket_number)} · {categories.find((c) => c[0] === t.category)?.[1] ?? "Muammo"}</p>
            <span className={`inline-flex items-center gap-1 text-xs font-medium ${t.status === "resolved" ? "text-status-green" : "text-status-warn"}`}>
              {t.status === "resolved" ? <CheckCircle2 className="size-3.5" /> : <Clock className="size-3.5" />}{customerStatus[t.status] ?? "Yuborildi"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{fmtDateTime(t.created_at)}</p>
          {t.latest_update && <p className="mt-1">Javob: {t.latest_update}</p>}
          {t.resolution_note && <p className="mt-1">Yechim: {t.resolution_note}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Short complaint form. Links the household's request/route/event automatically; asks a plain question only when ambiguous. */
export function HouseholdHelpDialog({ hid, open, onOpenChange, requests, events, routes }: { hid: string; open: boolean; onOpenChange: (o: boolean) => void; requests: Rq[]; events: Ev[]; routes: Rt[] }) {
  const qc = useQueryClient();
  const [category, setCategory] = useState("");
  const [text, setText] = useState("");
  const [eventChoice, setEventChoice] = useState<string | null>(null);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState<{ number: number } | null>(null);

  const active = requests.find((r) => r.status !== "closed") ?? null;
  const recentEvents = events.filter((e) => Date.now() - new Date(e.driver_recorded_at).getTime() < 14 * 86_400_000).slice(0, 3);
  const needsEvent = category === "waste_left";
  const ambiguous = needsEvent && recentEvents.length > 1;
  const chosenEvent = needsEvent ? (ambiguous ? recentEvents.find((e) => e.id === eventChoice) ?? null : recentEvents[0] ?? null) : null;
  const textRequired = category === "other";
  const label = categories.find((c) => c[0] === category)?.[1] ?? "";

  const reset = () => { setCategory(""); setText(""); setEventChoice(null); setDone(null); setKey(crypto.randomUUID()); submit.reset(); };
  const submit = useMutation({
    mutationFn: async () => {
      const route = chosenEvent ? chosenEvent.route_id : category === "missed_vehicle" ? active?.assigned_route_id ?? null : null;
      const request = chosenEvent?.waste_request_id ?? active?.id ?? null;
      const description = text.trim().length >= 5 ? text.trim() : text.trim() ? `${label}: ${text.trim()}` : label;
      const { data, error } = await supabase.rpc("submit_service_ticket", { p_household: hid, p_category: category, p_description: description, p_request: request as string, p_route: route as string, p_event: (chosenEvent?.id ?? null) as string, p_key: key });
      if (error) throw error;
      const t = await supabase.from("service_tickets").select("ticket_number").eq("id", data).single();
      if (t.error) throw t.error;
      return t.data.ticket_number;
    },
    onSuccess: (n) => { setDone({ number: n }); qc.invalidateQueries({ queryKey: ["household-tickets", hid] }); },
  });

  const routeLabel = (id: string) => { const r = routes.find((x) => x.id === id); return r ? friendlyWindow(r.planned_start_at, r.planned_end_at) : ""; };
  const canSend = !!category && (!textRequired || text.trim().length >= 5) && (!ambiguous || !!eventChoice) && !submit.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Muammo haqida xabar berish</DialogTitle>
          <DialogDescription>Rasm shart emas.</DialogDescription>
        </DialogHeader>
        {done ? (
          <div role="status" className="space-y-2">
            <p className="flex items-center gap-2 text-lg font-semibold text-status-green"><CheckCircle2 className="size-5" /> Yuborildi</p>
            <p>Murojaat raqami: <strong>{ticketNo(done.number)}</strong></p>
            <p className="text-sm text-muted-foreground">Holatini “Mening murojaatlarim” bo‘limida ko‘rasiz.</p>
            <DialogFooter><Button size="lg" onClick={() => { onOpenChange(false); reset(); }}>Yopish</Button></DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">1. Muammo turini tanlang</legend>
              <div className="grid gap-2" role="radiogroup" aria-label="Muammo turini tanlang">
                {categories.map(([v, l]) => (
                  <Button key={v} type="button" role="radio" aria-checked={category === v} variant={category === v ? "default" : "outline"} size="lg" className="h-12 justify-start text-base" onClick={() => { setCategory(v); setEventChoice(null); }}>{l}</Button>
                ))}
              </div>
            </fieldset>
            {ambiguous && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Qaysi yig‘ish haqida?</legend>
                <div className="grid gap-2">
                  {recentEvents.map((e) => (
                    <Button key={e.id} type="button" role="radio" aria-checked={eventChoice === e.id} variant={eventChoice === e.id ? "default" : "outline"} className="h-11 justify-start" onClick={() => setEventChoice(e.id)}>{routeLabel(e.route_id) || fmtDateTime(e.driver_recorded_at)}</Button>
                  ))}
                </div>
              </fieldset>
            )}
            {category && (
              <div>
                <Label htmlFor="help-text">2. Qisqa izoh {textRequired ? "" : "(ixtiyoriy)"}</Label>
                <Textarea id="help-text" className="mt-1" value={text} onChange={(e) => setText(e.target.value)} maxLength={900} />
              </div>
            )}
            {submit.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(submit.error)} Qayta urinib ko‘ring.</p>}
            <DialogFooter>
              <Button size="lg" className="w-full" disabled={!canSend} onClick={() => submit.mutate()}>
                {submit.isPending ? <Loader2 className="animate-spin" /> : <Send />} Yuborish
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

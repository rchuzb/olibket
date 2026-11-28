import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertOctagon, CheckCircle2, CircleSlash, Flag, Loader2, PackageMinus, Play, Trash2, Truck, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { AppShell, Section } from "@/components/olib/AppShell";
import { useRealtimeInvalidate } from "@/components/olib/realtime";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { amountLabel, errorMessage, fmtWindow, outcomeLabel, routeStatusLabel } from "@/lib/format";

export const Route = createFileRoute("/haydovchi")({
  head: () => ({
    meta: [
      { title: "Bugungi yo‘nalish — OlibKet" },
      { name: "description", content: "Haydovchi uchun yo‘nalish va xonadonlar ro‘yxati." },
      { property: "og:title", content: "Bugungi yo‘nalish — OlibKet" },
      { property: "og:description", content: "Haydovchi yo‘nalishi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="driver">{({ uid }) => <DriverView uid={uid} />}</AppShell>,
});

type Outcome = "collected" | "not_presented" | "partial" | "unable_to_collect";

function DriverView({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const key = ["driver", uid];
  useRealtimeInvalidate(["routes", "waste_requests", "collection_events"], [key], true);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await supabase.from("routes").select("*, vehicles(display_name, plate_number, operational_status), route_streets(stop_order, street_id, streets(name))")
        .eq("driver_id", uid).in("status", ["scheduled", "in_progress", "delayed"]).order("planned_start_at");
      if (r.error) throw r.error;
      const streetIds = (r.data ?? []).flatMap((x) => x.route_streets.map((s) => s.street_id));
      const routeIds = (r.data ?? []).map((x) => x.id);
      const [hh, ev] = await Promise.all([
        streetIds.length ? supabase.from("households").select("id, street_id, house_number, resident_count, waste_requests(id, status, estimated_amount)").in("street_id", streetIds).eq("active", true) : Promise.resolve({ data: [], error: null }),
        routeIds.length ? supabase.from("collection_events").select("*").in("route_id", routeIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (hh.error) throw hh.error;
      if (ev.error) throw ev.error;
      return { routes: r.data ?? [], households: hh.data ?? [], events: ev.data ?? [] };
    },
  });

  const [dlg, setDlg] = useState<null | { kind: "outcome"; route: string; household: string; outcome: Outcome; label: string } | { kind: "breakdown"; route: string } | { kind: "complete"; route: string; unhandled: number }>(null);
  const [note, setNote] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const act = useMutation({
    mutationFn: async (fn: () => PromiseLike<{ error: unknown }>) => { const { error } = await fn(); if (error) throw error; },
    onSuccess: () => { toast.success("Server tasdiqladi: saqlandi"); setDlg(null); setNote(""); refresh(); },
    onError: (e) => toast.error(errorMessage(e) + " — saqlanmadi"),
  });

  const record = (route: string, household: string, outcome: Outcome, n: string) =>
    act.mutate(() => supabase.rpc("record_collection", { p_route: route, p_household: household, p_outcome: outcome, p_note: n }));

  if (q.isLoading) return <div className="grid h-60 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  if (q.isError) return <Section title="Xatolik"><p className="text-sm text-destructive">{errorMessage(q.error)}</p><Button className="mt-3" onClick={() => q.refetch()}>Qayta yuklash</Button></Section>;
  if(!q.data)return null;
  const { routes, households, events } = q.data;

  return (
    <div className="space-y-5" data-demo="driver" id="reyslar">
      <GuidedDemo />
      {act.isError&&<p role="alert" className="text-sm text-destructive">{errorMessage(act.error)} — saqlanmadi.</p>}
      <h1 className="font-display text-2xl font-extrabold">Bugungi yo‘nalish</h1>
      {routes.length === 0 && <Section title="Yo‘nalish yo‘q"><p className="text-sm text-muted-foreground">Sizga hozircha yo‘nalish biriktirilmagan. Dispetcher biriktirganda bildirishnoma keladi.</p></Section>}
      {routes.map((r) => {
        const stops = [...r.route_streets].sort((a, b) => a.stop_order - b.stop_order);
        const routeHh = households.filter((h) => stops.some((s) => s.street_id === h.street_id));
        const unhandled = routeHh.filter((h) => !events.some((e) => e.route_id === r.id && e.household_id === h.id)).length;
        const started = r.status === "in_progress";
        return (
          <div key={r.id} className="space-y-4">
            <Section title={fmtWindow(r.planned_start_at, r.planned_end_at)} action={<span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium">{routeStatusLabel[r.status]}</span>}>
              <p className="flex items-center gap-2 text-sm"><Truck className="size-4 text-primary" /> {r.vehicles?.display_name} · {r.vehicles?.plate_number}</p>
              {r.status === "delayed" && <p className="mt-2 flex items-center gap-1.5 rounded-md bg-status-warn-soft p-2 text-sm text-status-warn"><AlertOctagon className="size-4" /> {r.delay_reason} — dispetcher yangi mashina yoki vaqt belgilaydi.</p>}
              <p className="mt-2 text-sm text-muted-foreground">{routeHh.length - unhandled} / {routeHh.length} xonadon qayd etildi</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {r.status === "scheduled" && (
                  <Button size="lg" disabled={act.isPending} onClick={() => act.mutate(() => supabase.rpc("start_route", { p_route: r.id }))}><Play /> Yo‘nalishni boshlash</Button>
                )}
                {started && <Button size="lg" onClick={() => setDlg({ kind: "complete", route: r.id, unhandled })}><Flag /> Yakunlash</Button>}
                {(r.status === "scheduled" || started) && (
                  <Button size="lg" variant="outline" className="border-destructive/40 text-destructive" onClick={() => setDlg({ kind: "breakdown", route: r.id })}><AlertOctagon /> Mashina buzildi</Button>
                )}
              </div>
            </Section>

            {stops.map((s) => (
              <Section key={s.street_id} title={`${s.stop_order}. ${s.streets?.name ?? ""}`}>
                <ul className="divide-y">
                  {routeHh.filter((h) => h.street_id === s.street_id).sort((a, b) => Number(a.house_number) - Number(b.house_number)).map((h) => {
                    const ev = events.find((e) => e.route_id === r.id && e.household_id === h.id);
                    const req = h.waste_requests.find((w) => ["open", "assigned"].includes(w.status));
                    return (
                      <li key={h.id} className="py-3">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold">{h.house_number}-uy</p>
                            <p className="text-xs text-muted-foreground">
                              {req ? <span className="inline-flex items-center gap-1 text-status-red"><Trash2 className="size-3" /> So‘rov: {amountLabel[req.estimated_amount]}</span> : "So‘rov yo‘q"}
                            </p>
                          </div>
                          {ev && <span className="flex items-center gap-1 text-xs font-medium"><CheckCircle2 className="size-3.5 text-primary" /> {outcomeLabel[ev.driver_outcome]}</span>}
                        </div>
                        {!ev && started && (
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Button size="sm" disabled={act.isPending} onClick={() => record(r.id, h.id, "collected", "")}><CheckCircle2 /> Olib ketildi</Button>
                            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => record(r.id, h.id, "not_presented", "")}><CircleSlash /> Chiqindi chiqarilmagan</Button>
                            <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "outcome", route: r.id, household: h.id, outcome: "partial", label: "Qisman olindi" })}><PackageMinus /> Qisman olindi</Button>
                            <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "outcome", route: r.id, household: h.id, outcome: "unable_to_collect", label: "Olib ketib bo‘lmadi" })}><XCircle /> Olib ketib bo‘lmadi</Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Section>
            ))}
          </div>
        );
      })}

      <Dialog open={!!dlg} onOpenChange={(o) => { if (!o) { setDlg(null); setNote(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dlg?.kind === "outcome" ? dlg.label : dlg?.kind === "breakdown" ? "Mashina buzildi" : "Yo‘nalishni yakunlash"}</DialogTitle>
            <DialogDescription>
              {dlg?.kind === "outcome" && "Izoh yoki sababni yozing (majburiy)."}
              {dlg?.kind === "breakdown" && "Qisqa izoh yozing. Dispetcher va xonadonlarga xabar beriladi. Qayd etilgan yozuvlar saqlanadi."}
              {dlg?.kind === "complete" && (dlg.unhandled > 0 ? `${dlg.unhandled} ta xonadon qayd etilmagan. Ular keyingi navbatga o‘tkaziladi — sababini yozing.` : "Barcha xonadonlar qayd etildi.")}
            </DialogDescription>
          </DialogHeader>
          {!(dlg?.kind === "complete" && dlg.unhandled === 0) && <Textarea aria-label="Haydovchi izohi" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />}
          {act.isError&&<p role="alert" className="text-destructive">{errorMessage(act.error)}</p>}
          <DialogFooter>
            <Button disabled={act.isPending || (!(dlg?.kind === "complete" && dlg.unhandled === 0) && note.trim().length < 3)} onClick={() => {
              if (!dlg) return;
              if (dlg.kind === "outcome") record(dlg.route, dlg.household, dlg.outcome, note);
              else if (dlg.kind === "breakdown") act.mutate(() => supabase.rpc("report_breakdown", { p_route: dlg.route, p_note: note }));
              else act.mutate(() => supabase.rpc("complete_route", { p_route: dlg.route, p_note: note }));
            }}>
              {act.isPending && <Loader2 className="animate-spin" />} Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

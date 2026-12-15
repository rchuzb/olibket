import { DriverSpecialOrders } from "@/components/olib/SpecialOrders";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertOctagon, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleSlash, Flag, Loader2, MapPin, PackageMinus, Play, Trash2, Truck, Undo2, XCircle } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { routeNo, routeTimeliness } from "@/lib/timeliness";
import { supabase } from "@/integrations/supabase/client";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { AppShell, Section } from "@/components/olib/AppShell";
import { useRealtimeInvalidate } from "@/components/olib/realtime";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { amountLabel, errorMessage, fmtWindow, outcomeLabel, routeStatusLabel } from "@/lib/format";

export const Route = createFileRoute("/haydovchi")({
  staticData: { sitemap: false },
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
const OTHER: { o: Outcome; label: string; Icon: typeof CircleSlash; needsNote: boolean }[] = [
  { o: "not_presented", label: "Chiqindi chiqarilmagan", Icon: CircleSlash, needsNote: false },
  { o: "partial", label: "Qisman olindi", Icon: PackageMinus, needsNote: true },
  { o: "unable_to_collect", label: "Olib ketib bo‘lmadi", Icon: XCircle, needsNote: true },
];

function DriverView({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const key = ["driver", uid];
  useRealtimeInvalidate(["routes", "waste_requests", "collection_events"], [key], true);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await supabase.from("routes").select("*, vehicles(display_name, plate_number, operational_status, payload_capacity_kg, current_load_kg, safety_margin_percent), route_streets(stop_order, street_id, streets(name, preparation_lead_minutes))")
        .eq("driver_id", uid).in("status", ["scheduled", "in_progress", "delayed"]).order("planned_start_at");
      if (r.error) throw r.error;
      const routeIds = (r.data ?? []).map((x) => x.id);
      const [hh, ev, rh] = await Promise.all([
        routeIds.length ? supabase.from("route_households").select("route_id, household_id, households(id, street_id, house_number, resident_count, latitude, longitude, waste_requests(id, status, estimated_amount, assigned_route_id))").in("route_id", routeIds) : Promise.resolve({ data: [], error: null }),
        routeIds.length ? supabase.from("collection_events").select("*").in("route_id", routeIds) : Promise.resolve({ data: [], error: null }),
        routeIds.length ? supabase.from("collection_corrections").select("collection_event_id, status").eq("status", "pending_review") : Promise.resolve({ data: [], error: null }),
      ]);
      if (hh.error) throw hh.error;
      if (ev.error) throw ev.error;
      if (rh.error) throw rh.error;
      return { routes: r.data ?? [], stops: hh.data ?? [], events: ev.data ?? [], pendingCorrections: (rh.data ?? []).map((c) => c.collection_event_id) };
    },
  });

  const [dlg, setDlg] = useState<null | { kind: "other"; route: string; household: string; after: () => void } | { kind: "correct"; event: string; current: Outcome } | { kind: "breakdown"; route: string } | { kind: "complete"; route: string; unhandled: number; names: string[] }>(null);
  const [choice, setChoice] = useState<Outcome | null>(null);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [weight, setWeight] = useState("");
  const [idx, setIdx] = useState<Record<string, number>>({});
  const [list, setList] = useState<"left" | "done">("left");
  const [sel, setSel] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [unsent, setUnsent] = useState<null | { label: string; run: () => void; msg: string }>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const closeDlg = () => { setDlg(null); setNote(""); setReason(""); setWeight(""); setChoice(null); };

  const act = useMutation({
    mutationFn: async (v: { label: string; fn: () => PromiseLike<{ error: unknown }>; after?: (() => void) | undefined }) => { const { error } = await v.fn(); if (error) throw error; },
    onSuccess: (_d, v) => { toast.success(`Server tasdiqladi: ${v.label}`); setSaved(v.label); setUnsent(null); closeDlg(); v.after?.(); refresh(); },
    onError: (e, v) => { setSaved(null); setUnsent({ label: v.label, msg: errorMessage(e), run: () => act.mutate(v) }); },
  });

  if (q.isLoading) return <div className="grid h-60 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  if (q.isError) return <Section title="Xatolik"><p className="text-sm text-destructive">{errorMessage(q.error)}</p><Button className="mt-3" onClick={() => q.refetch()}>Qayta yuklash</Button></Section>;
  if(!q.data)return null;
  const { routes, stops, events, pendingCorrections } = q.data;
  const record = (route: string, household: string, outcome: Outcome, n: string, after?: (() => void) | undefined, kg = 0) =>
    act.mutate({ label: outcomeLabel[outcome] ?? "saqlandi", fn: () => supabase.rpc("record_collection_weight", { p_route: route, p_household: household, p_outcome: outcome, p_note: n, p_weight: kg }), after });
  const other = OTHER.find((x) => x.o === choice);

  const active = routes.find((r) => r.id === sel) ?? routes.find((r) => r.status === "in_progress") ?? routes[0];
  const nameShort = (n: string | undefined) => (n ?? "").replace(/^Namuna\s+/, "");

  return (
    <div className="space-y-5" data-demo="driver" id="reyslar">
      {unsent && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"><p className="font-semibold text-destructive">Hali yuborilmadi: {unsent.label}</p><p>{unsent.msg}</p><div className="mt-2 flex gap-2"><Button size="sm" disabled={act.isPending} onClick={unsent.run}>{act.isPending && <Loader2 className="animate-spin" />} Qayta yuborish</Button><Button size="sm" variant="outline" onClick={() => setUnsent(null)}>Yopish</Button></div></div>}
      {saved && !unsent && <p role="status" className="rounded-md bg-accent p-2 text-sm text-accent-foreground"><CheckCircle2 className="mr-1 inline size-4" />Saqlandi: {saved}</p>}
      {!active && <section className="rounded-2xl border bg-card p-6 text-center shadow-[var(--shadow-card)]"><p className="font-display text-xl font-bold">Hozircha yo‘nalish yo‘q.</p><p className="mt-1 text-sm text-muted-foreground">Yo‘nalish biriktirilganda xabar beramiz.</p></section>}
      {routes.length > 1 && (
        <div role="radiogroup" aria-label="Yo‘nalishlar" className="grid gap-2 sm:grid-cols-2">
          {routes.map((r) => <button key={r.id} type="button" role="radio" aria-checked={active?.id === r.id} onClick={() => setSel(r.id)} className={`rounded-lg border p-2 text-left text-sm ${active?.id === r.id ? "border-primary bg-accent" : ""}`}><span className="block font-semibold">{routeNo(r.route_number)} · {fmtWindow(r.planned_start_at, r.planned_end_at)}</span><span className="block text-xs text-muted-foreground">{routeStatusLabel[r.status]} · {[...r.route_streets].sort((a, b) => a.stop_order - b.stop_order).map((s) => nameShort(s.streets?.name)).join(", ")}</span></button>)}
        </div>
      )}
      {active && (() => {
        const r = active;
        const order = new Map(r.route_streets.map((s) => [s.street_id, s.stop_order]));
        const sname = new Map(r.route_streets.map((s) => [s.street_id, s.streets?.name ?? ""]));
        const list0 = stops.filter((s) => s.route_id === r.id).flatMap((s) => s.households ? [s.households] : []).sort((a, b) => (order.get(a.street_id) ?? 0) - (order.get(b.street_id) ?? 0) || a.house_number.localeCompare(b.house_number, "uz", { numeric: true }));
        const evOf = (hid: string) => events.find((e) => e.route_id === r.id && e.household_id === hid);
        const done = list0.filter((h) => evOf(h.id)); const left = list0.filter((h) => !evOf(h.id));
        const okCount = done.filter((h) => evOf(h.id)?.driver_outcome === "collected").length;
        const started = r.status === "in_progress";
        const t = routeTimeliness(r);
        const firstLeft = Math.max(0, list0.findIndex((h) => !evOf(h.id)));
        const i = Math.min(idx[r.id] ?? firstLeft, Math.max(0, list0.length - 1));
        const cur = list0[i];
        const ev = cur ? evOf(cur.id) : undefined;
        const req = cur?.waste_requests.find((w) => w.assigned_route_id === r.id || w.status === "open");
        // Next unresolved stop after the current one, wrapping to earlier skipped stops; never marks anything done.
        const nextLeft = (from: number) => { const after = list0.findIndex((h, k) => k > from && !evOf(h.id) && h.id !== list0[from]?.id); if (after >= 0) return after; const before = list0.findIndex((h, k) => k < from && !evOf(h.id)); return before >= 0 ? before : from; };
        const go = (j: number) => setIdx({ ...idx, [r.id]: j });
        const streets = [...r.route_streets].sort((a, b) => a.stop_order - b.stop_order).map((s) => s.streets?.name).join(", ");
        const muammo = (r.status === "scheduled" || started) && <Button variant="outline" className="border-destructive/40 text-destructive" onClick={() => setDlg({ kind: "breakdown", route: r.id })}><AlertOctagon /> Muammo: mashina buzildi</Button>;
        return (
          <div key={r.id} className="space-y-4">
            {r.vehicles?.payload_capacity_kg != null && <div className="border-y py-3 text-sm"><p className="font-semibold">{r.vehicles.display_name} · taxminiy yuk {Math.round(r.vehicles.current_load_kg)} / {r.vehicles.payload_capacity_kg} kg</p><p className="text-muted-foreground">Qolgan sig‘im: {Math.round(r.vehicles.payload_capacity_kg * (1-r.vehicles.safety_margin_percent/100) - r.vehicles.current_load_kg)} kg {r.is_demo ? "· DEMO" : ""}</p>{started && <Button variant="outline" className="mt-2" disabled={act.isPending || r.vehicles.current_load_kg === 0} onClick={() => act.mutate({ label: "yuk tushirildi", fn: () => supabase.rpc("driver_unload", { p_route: r.id }) })}><PackageMinus />Yuk tushirildi</Button>}<p className="mt-1 text-xs text-muted-foreground">Amallarni faqat transport to‘xtaganida bajaring.</p></div>}
            {!started && (
              <section className="rounded-2xl border bg-card p-4 shadow-[var(--shadow-card)]" aria-label="Biriktirilgan yo‘nalish">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"><p className="min-w-0 font-display text-xl font-bold">{streets}</p><span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium">{routeStatusLabel[r.status]}</span></div>
                <p className="mt-1 text-sm">{fmtWindow(r.planned_start_at, r.planned_end_at)} · {list0.length} ta uy</p>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Truck className="size-4" /> {r.vehicles?.display_name} · {r.vehicles?.plate_number}{r.vehicles?.operational_status === "broken" ? " · Buzilgan" : ""}</p>
                {r.status === "delayed" && <p className="mt-2 rounded-md bg-status-warn-soft p-2 text-sm text-status-warn">Kechikmoqda: {r.delay_reason}</p>}
                {t.overdue && <p className="mt-2 rounded-md bg-status-warn-soft p-2 text-sm text-status-warn">Reja vaqti o‘tgan. Dispetcherga xabar bering.</p>}
                <div className="mt-4 grid gap-2">
                  {r.status === "scheduled" && <Button size="lg" className="h-14 text-base" disabled={act.isPending} onClick={() => act.mutate({ label: "reys boshlandi", fn: () => supabase.rpc("start_route", { p_route: r.id }) })}>{act.isPending ? <Loader2 className="animate-spin" /> : <Play />} Boshlash</Button>}
                  {muammo}
                </div>
              </section>
            )}

            {started && <>
              <p className="text-sm font-medium" data-testid="driver-progress">{routeNo(r.route_number)} · {done.length} ta qayd etildi · {left.length} ta qoldi{t.overdue && <span className="ml-2 rounded-full bg-status-warn-soft px-2 py-0.5 text-xs text-status-warn">Vaqti o‘tgan</span>}</p>
              {cur && (
                <section className="rounded-2xl border-2 border-primary/40 bg-card p-4 shadow-[var(--shadow-card)]" aria-label="Joriy xonadon">
                  <p className="text-sm font-semibold text-primary">{ev ? "Qayd etilgan uy" : "Keyingi uy"}</p>
                  <p className="font-display text-3xl font-extrabold">{nameShort(sname.get(cur.street_id))}, {cur.house_number}-uy</p>
                  <p className="mt-1 text-base">{req ? <span className="inline-flex items-center gap-1"><Trash2 className="size-4 text-status-red" /> Chiqindi: {amountLabel[req.estimated_amount]}</span> : "So‘rov yo‘q — chiqarilgan bo‘lsa oling"}</p>
                  {ev ? (
                    <div className="mt-3 rounded-md bg-muted p-3 text-sm"><p className="font-semibold"><CheckCircle2 className="mr-1 inline size-4 text-primary" />{outcomeLabel[ev.driver_outcome]}</p>{ev.driver_note && <p>Izoh: {ev.driver_note}</p>}
                      {pendingCorrections.includes(ev.id) ? <p className="mt-1 text-status-warn">Tuzatish dispetcher ko‘rib chiqishida.</p> : <Button size="sm" variant="link" className="h-auto px-0" onClick={() => setDlg({ kind: "correct", event: ev.id, current: ev.driver_outcome })}><Undo2 /> Xato qayd etdim</Button>}
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-2">
                      <Button size="lg" className="h-14 text-base" disabled={act.isPending} onClick={() => record(r.id, cur.id, "collected", "", () => go(nextLeft(i)))}>{act.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Olib ketildi</Button>
                      <Button size="lg" variant="outline" disabled={act.isPending} onClick={() => setDlg({ kind: "other", route: r.id, household: cur.id, after: () => go(nextLeft(i)) })}>Boshqa holat</Button>
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button variant="outline" disabled={i === 0} onClick={() => go(i - 1)}><ChevronLeft /> Oldingi uy</Button>
                    <Button variant="outline" disabled={i >= list0.length - 1} onClick={() => go(i + 1)}>Keyingi uy <ChevronRight /></Button>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">O‘tkazib yuborilgan uy qayd etilmagan bo‘lib qoladi.</p>
                </section>
              )}
              {!cur && <p className="text-sm text-muted-foreground">Bu reysda xonadon yo‘q.</p>}
              <div className="grid gap-2">{muammo}</div>
              <Collapsible>
                <CollapsibleTrigger asChild><Button variant="ghost" className="w-full justify-between">Barcha to‘xtashlar va reys amallari <ChevronDown /></Button></CollapsibleTrigger>
                <CollapsibleContent className="space-y-3 pt-2">
                  <p className="text-sm">Olib ketildi: <strong>{okCount}</strong> · Boshqa holat: <strong>{done.length - okCount}</strong> · Qoldi: <strong>{left.length}</strong></p>
                  <div className="flex gap-1"><Button size="sm" variant={list === "left" ? "default" : "outline"} onClick={() => setList("left")}>Qolganlar ({left.length})</Button><Button size="sm" variant={list === "done" ? "default" : "outline"} onClick={() => setList("done")}>Qayd etilganlar ({done.length})</Button></div>
                  <ul className="divide-y rounded-md border">
                    {(list === "left" ? left : done).map((h) => { const e = evOf(h.id); const j = list0.indexOf(h); return (
                      <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 text-sm">
                        <span className="min-w-0 truncate">{nameShort(sname.get(h.street_id))} · {h.house_number}-uy{e ? ` — ${outcomeLabel[e.driver_outcome]}` : ""}</span>
                        <Button size="sm" variant={j === i ? "default" : "ghost"} onClick={() => go(j)}>Ochish</Button>
                      </li>); })}
                  </ul>
                  {(list === "left" ? left : done).length === 0 && <p className="text-sm text-muted-foreground">{list === "left" ? "Qolgan xonadon yo‘q." : "Hali qayd etilgan xonadon yo‘q."}</p>}
                  {cur?.latitude != null && cur.longitude != null && <a className="inline-flex items-center gap-1 text-sm text-primary underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${cur.latitude},${cur.longitude}`}><MapPin className="size-4" /> Joriy uy xaritada (demo koordinata)</a>}
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Truck className="size-4" /> {r.vehicles?.display_name} · {r.vehicles?.plate_number} · {fmtWindow(r.planned_start_at, r.planned_end_at)}</p>
                  <Button variant="outline" disabled={(r.vehicles?.current_load_kg ?? 0) > 0} onClick={() => setDlg({ kind: "complete", route: r.id, unhandled: left.length, names: left.map((h) => `${nameShort(sname.get(h.street_id))} · ${h.house_number}-uy`) })}><Flag /> Reysni yakunlash</Button>
                  {(r.vehicles?.current_load_kg ?? 0) > 0 && <p className="text-xs text-status-warn">Yakunlashdan oldin «Yuk tushirildi» amalini qayd eting.</p>}
                </CollapsibleContent>
              </Collapsible>
            </>}
          </div>
        );
      })()}
      <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Namoyish yo‘riqnomasi</summary><div className="mt-2"><GuidedDemo /></div></details>

      <Dialog open={!!dlg} onOpenChange={(o) => { if (!o) closeDlg(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dlg?.kind === "other" ? "Boshqa holat" : dlg?.kind === "correct" ? "Xato qayd etdim" : dlg?.kind === "breakdown" ? "Mashina buzildi" : "Yo‘nalishni yakunlash"}</DialogTitle>
            <DialogDescription>
              {dlg?.kind === "other" && "Holatni tanlang. Qisman yoki olib ketib bo‘lmagan holatda sabab majburiy."}
              {dlg?.kind === "correct" && "Asl yozuv saqlanadi. Xonadon allaqachon javob bergan bo‘lsa, tuzatish dispetcher tomonidan ko‘rib chiqiladi."}
              {dlg?.kind === "breakdown" && "Qisqa izoh yozing. Dispetcher va xonadonlarga xabar beriladi. Qayd etilgan yozuvlar saqlanadi."}
              {dlg?.kind === "complete" && (dlg.unhandled > 0 ? `${dlg.unhandled} ta xonadon qayd etilmagan. Ular bajarilgan deb belgilanmaydi va keyingi navbatga o‘tkaziladi — sababini yozing.` : "Barcha xonadonlar qayd etildi.")}
            </DialogDescription>
          </DialogHeader>
          {dlg?.kind === "complete" && dlg.unhandled > 0 && <ul className="max-h-40 overflow-y-auto rounded-md border p-2 text-sm" aria-label="Qolgan to‘xtashlar">{dlg.names.map((n) => <li key={n}>{n}</li>)}</ul>}
          {(dlg?.kind === "other" || dlg?.kind === "correct") && <div className="grid gap-2">{[...(dlg.kind === "correct" ? [{ o: "collected" as Outcome, label: "Olib ketildi", Icon: CheckCircle2, needsNote: false }] : []), ...OTHER].filter((x) => dlg.kind !== "correct" || x.o !== dlg.current).map((x) => <Button key={x.o} variant={choice === x.o ? "default" : "outline"} className="justify-start" aria-pressed={choice === x.o} onClick={() => setChoice(x.o)}><x.Icon /> {x.label}</Button>)}</div>}
          {!(dlg?.kind === "complete" && dlg.unhandled === 0) && <><Label htmlFor="driver-note">{dlg?.kind === "other" || dlg?.kind === "correct" ? `Izoh${other?.needsNote ? " (majburiy)" : " (ixtiyoriy)"}` : "Izoh"}</Label><Textarea id="driver-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></>}
          {dlg?.kind === "correct" && <><Label htmlFor="correct-reason">Tuzatish sababi (majburiy)</Label><Textarea id="correct-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></>}
          {dlg?.kind === "other" && choice === "partial" && <><Label htmlFor="partial-weight">Olingan chiqindining taxminiy og‘irligi · kg</Label><Input id="partial-weight" type="number" min="0.1" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} /></>}
          {act.isError && unsent && <p role="alert" className="text-destructive">Hali yuborilmadi: {unsent.msg}</p>}
          <DialogFooter>
            <Button disabled={act.isPending || (dlg?.kind === "other" && (!choice || (!!other?.needsNote && note.trim().length < 3))) || (dlg?.kind === "correct" && (!choice || reason.trim().length < 5 || (!!other?.needsNote && note.trim().length < 3))) || ((dlg?.kind === "breakdown" || (dlg?.kind === "complete" && dlg.unhandled > 0)) && note.trim().length < 3)} onClick={() => {
              if (!dlg) return;
              if (dlg.kind === "other" && choice) { if (choice === "partial" && Number(weight) <= 0) { toast.error("Olingan taxminiy og‘irlikni kiriting"); return; } const d0 = dlg; record(d0.route, d0.household, choice, note, d0.after, choice === "partial" ? Number(weight) : 0); }
              else if (dlg.kind === "correct" && choice) act.mutate({ label: "tuzatish yuborildi", fn: () => supabase.rpc("correct_collection", { p_event: dlg.event, p_outcome: choice, p_note: note, p_reason: reason }) });
              else if (dlg.kind === "breakdown") act.mutate({ label: "nosozlik qayd etildi", fn: () => supabase.rpc("report_breakdown", { p_route: dlg.route, p_note: note }) });
              else if (dlg.kind === "complete") act.mutate({ label: "reys yakunlandi", fn: () => supabase.rpc("complete_route", { p_route: dlg.route, p_note: note }) });
            }}>
              {act.isPending && <Loader2 className="animate-spin" />} Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DriverSpecialOrders uid={uid} />
    </div>
  );
}

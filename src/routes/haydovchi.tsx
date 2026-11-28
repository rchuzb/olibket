import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertOctagon, CheckCircle2, ChevronLeft, ChevronRight, CircleSlash, Flag, Loader2, MapPin, PackageMinus, Play, Trash2, Truck, Undo2, XCircle } from "lucide-react";
import { Label } from "@/components/ui/label";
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
      const r = await supabase.from("routes").select("*, vehicles(display_name, plate_number, operational_status), route_streets(stop_order, street_id, streets(name, preparation_lead_minutes))")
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

  const [dlg, setDlg] = useState<null | { kind: "other"; route: string; household: string } | { kind: "correct"; event: string; current: Outcome } | { kind: "breakdown"; route: string } | { kind: "complete"; route: string; unhandled: number }>(null);
  const [choice, setChoice] = useState<Outcome | null>(null);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [idx, setIdx] = useState<Record<string, number>>({});
  const [list, setList] = useState<"left" | "done">("left");
  const [unsent, setUnsent] = useState<null | { label: string; run: () => void; msg: string }>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const closeDlg = () => { setDlg(null); setNote(""); setReason(""); setChoice(null); };

  const act = useMutation({
    mutationFn: async (v: { label: string; fn: () => PromiseLike<{ error: unknown }>; after?: (() => void) | undefined }) => { const { error } = await v.fn(); if (error) throw error; },
    onSuccess: (_d, v) => { toast.success(`Server tasdiqladi: ${v.label}`); setUnsent(null); closeDlg(); v.after?.(); refresh(); },
    onError: (e, v) => setUnsent({ label: v.label, msg: errorMessage(e), run: () => act.mutate(v) }),
  });

  if (q.isLoading) return <div className="grid h-60 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  if (q.isError) return <Section title="Xatolik"><p className="text-sm text-destructive">{errorMessage(q.error)}</p><Button className="mt-3" onClick={() => q.refetch()}>Qayta yuklash</Button></Section>;
  if(!q.data)return null;
  const { routes, stops, events, pendingCorrections } = q.data;
  const record = (route: string, household: string, outcome: Outcome, n: string, after?: (() => void) | undefined) =>
    act.mutate({ label: outcomeLabel[outcome] ?? "saqlandi", fn: () => supabase.rpc("record_collection", { p_route: route, p_household: household, p_outcome: outcome, p_note: n }), after });
  const other = OTHER.find((x) => x.o === choice);

  return (
    <div className="space-y-5" data-demo="driver" id="reyslar">
      <GuidedDemo />
      {unsent && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"><p className="font-semibold text-destructive">Hali yuborilmadi: {unsent.label}</p><p>{unsent.msg}</p><p className="text-xs text-muted-foreground">Amal qurilmada saqlanmagan. Aloqa tiklangach qayta yuboring.</p><div className="mt-2 flex gap-2"><Button size="sm" disabled={act.isPending} onClick={unsent.run}>{act.isPending && <Loader2 className="animate-spin" />} Qayta yuborish</Button><Button size="sm" variant="outline" onClick={() => setUnsent(null)}>Yopish</Button></div></div>}
      <h1 className="font-display text-2xl font-extrabold">Bugungi yo‘nalish</h1>
      {routes.length === 0 && <Section title="Yo‘nalish yo‘q"><p className="text-sm text-muted-foreground">Sizga hozircha yo‘nalish biriktirilmagan. Dispetcher biriktirganda bildirishnoma keladi.</p></Section>}
      {routes.map((r) => {
        const order = new Map(r.route_streets.map((s) => [s.street_id, s.stop_order]));
        const sname = new Map(r.route_streets.map((s) => [s.street_id, s.streets?.name ?? ""]));
        const list0 = stops.filter((s) => s.route_id === r.id && s.households).map((s) => s.households!).sort((a, b) => (order.get(a.street_id) ?? 0) - (order.get(b.street_id) ?? 0) || Number(a.house_number) - Number(b.house_number));
        const evOf = (hid: string) => events.find((e) => e.route_id === r.id && e.household_id === hid);
        const done = list0.filter((h) => evOf(h.id)); const left = list0.filter((h) => !evOf(h.id));
        const started = r.status === "in_progress";
        const t = routeTimeliness(r);
        const firstLeft = Math.max(0, list0.findIndex((h) => !evOf(h.id)));
        const i = Math.min(idx[r.id] ?? firstLeft, Math.max(0, list0.length - 1));
        const cur = list0[i];
        const ev = cur ? evOf(cur.id) : undefined;
        const req = cur?.waste_requests.find((w) => w.assigned_route_id === r.id || w.status === "open");
        const nextLeft = (from: number) => { const j = list0.findIndex((h, k) => k > from && !evOf(h.id)); return j >= 0 ? j : from; };
        const go = (j: number) => setIdx({ ...idx, [r.id]: j });
        return (
          <div key={r.id} className="space-y-4">
            <Section title={`${routeNo(r.route_number)} · ${fmtWindow(r.planned_start_at, r.planned_end_at)}`} action={<span className="inline-flex gap-1"><span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium">{routeStatusLabel[r.status]}</span>{t.overdue && <span className="ml-1 rounded-full bg-status-warn-soft px-2.5 py-0.5 text-xs font-medium text-status-warn">Vaqti o‘tgan</span>}</span>}>
              <p className="flex items-center gap-2 text-sm"><Truck className="size-4 text-primary" /> {r.vehicles?.display_name} · {r.vehicles?.plate_number}{r.vehicles?.operational_status === "broken" ? " · Buzilgan" : ""}</p>
              {r.status === "delayed" && <p className="mt-2 flex items-center gap-1.5 rounded-md bg-status-warn-soft p-2 text-sm text-status-warn"><AlertOctagon className="size-4" /> {r.delay_reason} — dispetcher yangi mashina yoki vaqt belgilaydi.</p>}
              {t.overdue && r.status === "scheduled" && <p className="mt-2 rounded-md bg-status-warn-soft p-2 text-sm text-status-warn">Reja vaqti o‘tgan, reys boshlanmagan. Dispetcherga xabar bering.</p>}
              <p className="mt-2 text-sm"><strong>{done.length}</strong> bajarildi · <strong>{left.length}</strong> qoldi · jami {list0.length}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {r.status === "scheduled" && <Button size="lg" disabled={act.isPending} onClick={() => act.mutate({ label: "reys boshlandi", fn: () => supabase.rpc("start_route", { p_route: r.id }) })}><Play /> Yo‘nalishni boshlash</Button>}
                {started && <Button size="lg" variant="outline" onClick={() => setDlg({ kind: "complete", route: r.id, unhandled: left.length })}><Flag /> Yakunlash</Button>}
                {(r.status === "scheduled" || started) && <Button size="lg" variant="outline" className="border-destructive/40 text-destructive" onClick={() => setDlg({ kind: "breakdown", route: r.id })}><AlertOctagon /> Mashina buzildi</Button>}
              </div>
            </Section>

            {started && cur && (
              <section className="rounded-2xl border-2 border-primary/40 bg-card p-4 shadow-[var(--shadow-card)]" aria-label="Joriy xonadon">
                <p className="text-xs text-muted-foreground">To‘xtash {i + 1} / {list0.length} · {sname.get(cur.street_id)}</p>
                <p className="font-display text-3xl font-extrabold">{cur.house_number}-uy</p>
                <p className="mt-1 text-sm">{req ? <span className="inline-flex items-center gap-1 text-status-red"><Trash2 className="size-4" /> So‘rov: {amountLabel[req.estimated_amount]}</span> : "Faol so‘rov yo‘q — chiqindi chiqarilgan bo‘lsa olib keting"} · {cur.resident_count} kishi</p>
                {cur.latitude != null && cur.longitude != null && <a className="mt-1 inline-flex items-center gap-1 text-sm text-primary underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${cur.latitude},${cur.longitude}`}><MapPin className="size-4" /> Xaritada yo‘nalish (demo koordinata)</a>}
                {ev ? (
                  <div className="mt-3 rounded-md bg-muted p-3 text-sm"><p className="font-semibold"><CheckCircle2 className="mr-1 inline size-4 text-primary" />{outcomeLabel[ev.driver_outcome]}</p>{ev.driver_note && <p>Izoh: {ev.driver_note}</p>}
                    {pendingCorrections.includes(ev.id) ? <p className="mt-1 text-status-warn">Tuzatish dispetcher ko‘rib chiqishida.</p> : <Button size="sm" variant="link" className="h-auto px-0" onClick={() => setDlg({ kind: "correct", event: ev.id, current: ev.driver_outcome })}><Undo2 /> Xato qayd etdim</Button>}
                  </div>
                ) : (
                  <div className="mt-4 grid gap-2">
                    <Button size="lg" className="h-14 text-base" disabled={act.isPending} onClick={() => record(r.id, cur.id, "collected", "", () => go(nextLeft(i)))}>{act.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Olib ketildi</Button>
                    <Button size="lg" variant="outline" disabled={act.isPending} onClick={() => setDlg({ kind: "other", route: r.id, household: cur.id })}>Boshqa holat</Button>
                  </div>
                )}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant="outline" disabled={i === 0} onClick={() => go(i - 1)}><ChevronLeft /> Oldingi uy</Button>
                  <Button variant="outline" disabled={i >= list0.length - 1} onClick={() => go(i + 1)}>Keyingi uy <ChevronRight /></Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Keyingi uyga o‘tish yozuv yaratmaydi. Jonli GPS va aniq yetib kelish vaqti ulanmagan.</p>
              </section>
            )}

            <Section title="To‘xtashlar" action={<div className="flex gap-1"><Button size="sm" variant={list === "left" ? "default" : "outline"} onClick={() => setList("left")}>Qolganlar ({left.length})</Button><Button size="sm" variant={list === "done" ? "default" : "outline"} onClick={() => setList("done")}>Bajarilganlar ({done.length})</Button></div>}>
              <ul className="divide-y">
                {(list === "left" ? left : done).map((h) => { const e = evOf(h.id); const j = list0.indexOf(h); return (
                  <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 truncate">{sname.get(h.street_id)?.replace(/^Namuna\s+/, "")} · {h.house_number}-uy{e ? ` — ${outcomeLabel[e.driver_outcome]}` : ""}</span>
                    {started && <Button size="sm" variant={j === i ? "default" : "ghost"} onClick={() => go(j)}>Ochish</Button>}
                  </li>); })}
              </ul>
              {(list === "left" ? left : done).length === 0 && <p className="text-sm text-muted-foreground">{list === "left" ? "Qolgan xonadon yo‘q." : "Hali qayd etilgan xonadon yo‘q."}</p>}
            </Section>
          </div>
        );
      })}

      <Dialog open={!!dlg} onOpenChange={(o) => { if (!o) closeDlg(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dlg?.kind === "other" ? "Boshqa holat" : dlg?.kind === "correct" ? "Xato qayd etdim" : dlg?.kind === "breakdown" ? "Mashina buzildi" : "Yo‘nalishni yakunlash"}</DialogTitle>
            <DialogDescription>
              {dlg?.kind === "other" && "Holatni tanlang. Qisman yoki olib ketib bo‘lmagan holatda sabab majburiy."}
              {dlg?.kind === "correct" && "Asl yozuv saqlanadi. Xonadon allaqachon javob bergan bo‘lsa, tuzatish dispetcher tomonidan ko‘rib chiqiladi."}
              {dlg?.kind === "breakdown" && "Qisqa izoh yozing. Dispetcher va xonadonlarga xabar beriladi. Qayd etilgan yozuvlar saqlanadi."}
              {dlg?.kind === "complete" && (dlg.unhandled > 0 ? `${dlg.unhandled} ta xonadon qayd etilmagan. Ular avtomatik bajarilgan deb belgilanmaydi va keyingi navbatga o‘tkaziladi — sababini yozing.` : "Barcha xonadonlar qayd etildi.")}
            </DialogDescription>
          </DialogHeader>
          {(dlg?.kind === "other" || dlg?.kind === "correct") && <div className="grid gap-2">{[...(dlg.kind === "correct" ? [{ o: "collected" as Outcome, label: "Olib ketildi", Icon: CheckCircle2, needsNote: false }] : []), ...OTHER].filter((x) => dlg.kind !== "correct" || x.o !== dlg.current).map((x) => <Button key={x.o} variant={choice === x.o ? "default" : "outline"} className="justify-start" aria-pressed={choice === x.o} onClick={() => setChoice(x.o)}><x.Icon /> {x.label}</Button>)}</div>}
          {!(dlg?.kind === "complete" && dlg.unhandled === 0) && <><Label htmlFor="driver-note">{dlg?.kind === "other" || dlg?.kind === "correct" ? `Izoh${other?.needsNote ? " (majburiy)" : " (ixtiyoriy)"}` : "Izoh"}</Label><Textarea id="driver-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></>}
          {dlg?.kind === "correct" && <><Label htmlFor="correct-reason">Tuzatish sababi (majburiy)</Label><Textarea id="correct-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></>}
          {act.isError && unsent && <p role="alert" className="text-destructive">Hali yuborilmadi: {unsent.msg}</p>}
          <DialogFooter>
            <Button disabled={act.isPending || (dlg?.kind === "other" && (!choice || (!!other?.needsNote && note.trim().length < 3))) || (dlg?.kind === "correct" && (!choice || reason.trim().length < 5 || (!!other?.needsNote && note.trim().length < 3))) || ((dlg?.kind === "breakdown" || (dlg?.kind === "complete" && dlg.unhandled > 0)) && note.trim().length < 3)} onClick={() => {
              if (!dlg) return;
              if (dlg.kind === "other" && choice) record(dlg.route, dlg.household, choice, note);
              else if (dlg.kind === "correct" && choice) act.mutate({ label: "tuzatish yuborildi", fn: () => supabase.rpc("correct_collection", { p_event: dlg.event, p_outcome: choice, p_note: note, p_reason: reason }) });
              else if (dlg.kind === "breakdown") act.mutate({ label: "nosozlik qayd etildi", fn: () => supabase.rpc("report_breakdown", { p_route: dlg.route, p_note: note }) });
              else if (dlg.kind === "complete") act.mutate({ label: "reys yakunlandi", fn: () => supabase.rpc("complete_route", { p_route: dlg.route, p_note: note }) });
            }}>
              {act.isPending && <Loader2 className="animate-spin" />} Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

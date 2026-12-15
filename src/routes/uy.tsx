import { createFileRoute } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SpecialOrders } from "@/components/olib/SpecialOrders";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronDown, FlaskConical, History, LifeBuoy, Loader2, MapPin, ThumbsDown, ThumbsUp, Trash2, Truck, Undo2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { HouseholdHelpDialog, HouseholdTicketList } from "@/components/olib/HouseholdHelp";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HouseTimeline } from "@/components/olib/HouseTimeline";
import { AppShell, Section } from "@/components/olib/AppShell";
import { useRealtimeInvalidate } from "@/components/olib/realtime";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { amountLabel, errorMessage, fmtDateTime, fmtTime, friendlyWindow, outcomeLabel, disputeStatusLabel } from "@/lib/format";
import { routeTimeliness } from "@/lib/timeliness";

export const Route = createFileRoute("/uy")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Mening uyim — OlibKet" },
      { name: "description", content: "Xonadon holati, chiqindi signali va olib ketish tarixi." },
      { property: "og:title", content: "Mening uyim — OlibKet" },
      { property: "og:description", content: "Xonadon holati va olib ketish tarixi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="household">{({ uid, householdIds }) => householdIds[0] ? <HouseholdView uid={uid} hid={householdIds[0]} /> : <NoHousehold />}</AppShell>,
});

function NoHousehold() {
  return <Section title="Mening uyim"><p className="text-sm text-muted-foreground">Hisobingiz hali xonadonga biriktirilmagan.</p></Section>;
}


function HouseholdView({ uid, hid }: { uid: string; hid: string }) {
  const qc = useQueryClient();
  const key = ["household", hid];
  useRealtimeInvalidate(["waste_requests", "collection_events", "disputes", "routes"], [key, ["demand"]], true);

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [h, reqs, events, disputes, demand, routes] = await Promise.all([
        supabase.from("households").select("*, streets(name, neighborhood,is_demo,preparation_lead_minutes,preparation_instruction_confirmed)").eq("id", hid).single(),
        supabase.from("waste_requests").select("*").eq("household_id", hid).order("created_at", { ascending: false }).limit(20),
        supabase.from("collection_events").select("*, routes(planned_start_at, planned_end_at)").eq("household_id", hid).order("driver_recorded_at", { ascending: false }).limit(20),
        supabase.from("disputes").select("*").eq("household_id", hid).order("created_at", { ascending: false }),
        supabase.rpc("street_demand"),
        supabase.from("routes").select("*,route_streets(street_id),route_households(household_id)").order("created_at",{ascending:false}),
      ]);
      for (const r of [h, reqs, events, disputes, demand,routes]) if (r.error) throw r.error;
      if(!h.data)throw new Error("Xonadon topilmadi");
      const street = (demand.data ?? []).find((d) => d.street_id === h.data.street_id) ?? null;
      return { h: h.data, reqs: reqs.data ?? [], events: events.data ?? [], disputes: disputes.data ?? [], street, routes:(routes.data??[]).filter(r=>r.route_streets.some(s=>s.street_id===h.data.street_id)&&r.route_households.some(x=>x.household_id===hid)) };
    },
  });

  const [askAmount, setAskAmount] = useState(false);
  const [disputeFor, setDisputeFor] = useState<string | null>(null);
  const [disputeText, setDisputeText] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: async (amount: "one_bag" | "two_to_three_bags" | "more") => {
      const { error } = await supabase.rpc("submit_waste_request", { p_household: hid, p_amount: amount });
      if (error) throw error;
    },
    onSuccess: () => { setAskAmount(false); setNotice("So‘rovingiz qabul qilindi."); qc.invalidateQueries({ queryKey: key }); },
    onError: (e, v) => toast.error(errorMessage(e), { action: { label: "Qayta urinish", onClick: () => submit.mutate(v) } }),
  });
  const withdraw = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc("withdraw_waste_request", { p_request: id }); if (error) throw error; },
    onSuccess: () => { setNotice("So‘rov bekor qilindi."); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const respond = useMutation({
    mutationFn: async (v: { id: string; response: "confirmed" | "disputed"; text?: string }) => {
      const { error } = await supabase.rpc("respond_collection", { p_event: v.id, p_response: v.response, p_description: v.text ?? "" });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      setNotice(v.response === "confirmed" ? "Rahmat! Olib ketilgani tasdiqlandi." : "Xabaringiz yuborildi. Holatini murojaatlar bo‘limida ko‘rishingiz mumkin.");
      setDisputeFor(null); setDisputeText("");
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e, v) => toast.error(errorMessage(e), { action: { label: "Qayta urinish", onClick: () => respond.mutate(v) } }),
  });

  if (q.isLoading) return <div className="grid h-60 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  if (q.isError || !q.data) return <Section title="Xatolik"><p className="text-sm text-destructive">{errorMessage(q.error)}</p><Button className="mt-3" onClick={() => q.refetch()}>Qayta yuklash</Button></Section>;

  const { h, reqs, events, disputes, street,routes } = q.data;
  const active = reqs.find((r) => ["open", "assigned", "awaiting_confirmation", "disputed"].includes(r.status)) ?? null;
  const pendingEvent = events.find((e) => e.household_response === "pending");
  // Next unfinished trip that actually includes this household (a street can be split across trips).
  const nr = routes.filter((r) => ["scheduled", "in_progress", "delayed"].includes(r.status)).sort((a, b) => a.planned_start_at.localeCompare(b.planned_start_at))[0] ?? null;
  const linkedRoute = active?.assigned_route_id ? routes.find((r) => r.id === active.assigned_route_id) ?? null : null;
  const plan = linkedRoute ?? (!active ? nr : null);
  const planT = plan ? routeTimeliness(plan) : null;
  const late = !!plan && (plan.status === "delayed" || !!planT?.overdue);
  const prepAt = plan && h.streets?.preparation_instruction_confirmed && !late && plan.status === "scheduled"
    ? new Date(new Date(plan.planned_start_at).getTime() - h.streets.preparation_lead_minutes * 60000).toISOString() : null;
  const history = events.filter((e) => e.household_response !== "pending");
  const customerResponse: Record<string, string> = { confirmed: "Siz tasdiqladingiz", disputed: "Siz “olinmadi” dedingiz", no_response: "Javob olinmadi", not_applicable: "Javob talab qilinmadi" };

  return (
    <div className="space-y-5 pb-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h1 className="min-w-0 truncate font-display text-xl font-extrabold">{h.streets?.name}, {h.house_number}-uy</h1>
        {h.streets?.is_demo && <span className="rounded-full bg-status-warn-soft px-2 py-0.5 text-xs font-semibold text-status-warn">DEMO</span>}
      </div>

      {/* AREA A — next collection */}
      <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-[var(--shadow-card)]" data-demo="routes" id="reyslar" aria-labelledby="next-h">
        <h2 id="next-h" className="flex items-center gap-2 text-sm font-semibold opacity-90"><CalendarClock className="size-4" /> Keyingi olib ketish</h2>
        {plan ? (
          <>
            <p className="mt-2 font-display text-3xl font-extrabold" data-testid="next-window">{friendlyWindow(plan.planned_start_at, plan.planned_end_at)}</p>
            <p className="mt-2 text-base" data-testid="coverage">
              {plan.status === "in_progress" && !late ? "Mashina yo‘lga chiqdi."
                : late ? "Mashina kechikmoqda."
                : linkedRoute ? "So‘rovingiz qabul qilindi. Mashina shu vaqtda kelishi rejalashtirilgan."
                : "Ko‘changiz uchun yig‘ish belgilangan."}
            </p>
            {late && <p className="mt-1 text-sm opacity-90">{plan.delay_reason ? `${plan.delay_reason}. ` : ""}Yangi vaqt tasdiqlanganda xabar beramiz.</p>}
            {prepAt && <p className="mt-2 rounded-lg bg-primary-foreground/15 p-2 text-sm">Chiqindini {fmtTime(prepAt)} gacha belgilangan joyga chiqaring.</p>}
          </>
        ) : active && nr ? (
          <p className="mt-2 text-lg font-semibold" data-testid="coverage">Ko‘changiz uchun yig‘ish belgilangan. Sizning yangi so‘rovingiz uchun vaqt hali tasdiqlanmagan.</p>
        ) : (
          <>
            <p className="mt-2 font-display text-2xl font-extrabold" data-testid="coverage">Kelish vaqti hali belgilanmagan.</p>
            <p className="mt-1 text-base opacity-90">Vaqt belgilanganda sizga xabar beramiz.</p>
          </>
        )}
      </section>

      {/* AREA B — one primary action */}
      <div data-demo="signal" data-demo-confirm="confirmation" id="tasdiqlash">
        {notice && (
          <div role="status" className="mb-3 flex items-start gap-2 rounded-xl border border-status-green/40 bg-status-green-soft p-4 text-base font-medium text-status-green">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" /> <span className="min-w-0">{notice}</span>
          </div>
        )}
        {pendingEvent ? (
          <section className="rounded-2xl border-2 border-status-yellow/50 bg-status-yellow-soft p-5" aria-label="Tasdiqlash">
            <h2 className="font-display text-xl font-bold">Chiqindingiz olib ketildimi?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Haydovchi belgiladi: {fmtDateTime(pendingEvent.driver_recorded_at)}</p>
            <div className="mt-4 grid gap-3">
              <Button size="lg" className="h-14 text-lg" disabled={respond.isPending} onClick={() => respond.mutate({ id: pendingEvent.id, response: "confirmed" })}>
                {respond.isPending && respond.variables?.response === "confirmed" ? <Loader2 className="animate-spin" /> : <ThumbsUp className="!size-5" />} Ha, olib ketildi
              </Button>
              <Button size="lg" variant="outline" className="h-14 bg-card text-lg" disabled={respond.isPending} onClick={() => setDisputeFor(pendingEvent.id)}><ThumbsDown className="!size-5" /> Yo‘q, olinmadi</Button>
            </div>
          </section>
        ) : active ? (
          <section className="rounded-2xl border-2 border-status-red/30 bg-status-red-soft p-5" aria-label="Faol so‘rov">
            <p className="flex items-center gap-2 font-display text-xl font-bold"><Trash2 className="size-5 text-status-red" /> Chiqindi borligi bildirildi.</p>
            <p className="mt-1 text-sm text-muted-foreground">So‘rovingiz qabul qilindi · {amountLabel[active.estimated_amount]} · {fmtDateTime(active.created_at)}</p>
            {active.status === "open" && !active.assigned_route_id ? (
              <Button variant="link" className="mt-1 h-auto px-0 text-base" disabled={withdraw.isPending} onClick={() => withdraw.mutate(active.id)}><Undo2 /> Bekor qilish</Button>
            ) : (
              <Button variant="link" className="mt-1 h-auto px-0 text-left text-base whitespace-normal" onClick={() => setHelpOpen(true)}>O‘zgartirish kerakmi? Muammo haqida xabar bering.</Button>
            )}
          </section>
        ) : (
          <Button size="lg" className="h-20 w-full rounded-2xl text-xl font-bold" disabled={submit.isPending} onClick={() => setAskAmount(true)}>
            <Trash2 className="!size-6" /> Chiqindi bor
          </Button>
        )}
        {[submit.error, withdraw.error, respond.error].filter(Boolean).map((e, i) => <p key={i} role="alert" className="mt-2 text-sm text-destructive">{errorMessage(e)} Qayta urinib ko‘ring.</p>)}
      </div>

      {/* AREA C — help */}
      <Button variant="outline" size="lg" className="h-14 w-full text-base" onClick={() => setHelpOpen(true)}><LifeBuoy className="!size-5" /> Muammo haqida xabar berish</Button>

      {/* Secondary content */}
      <div className="divide-y rounded-xl border bg-card">
        <Collapse title="Oldingi yig‘ishlar" icon={<History className="size-4" />}>
          {history.length === 0 && <p className="text-sm text-muted-foreground">Hali yozuv yo‘q.</p>}
          <ul className="divide-y">
            {history.map((e) => {
              const d = disputes.find((x) => x.collection_event_id === e.id);
              return (
                <li key={e.id} className="py-2 text-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <p className="min-w-0 font-medium">{fmtDateTime(e.driver_recorded_at)} · {outcomeLabel[e.driver_outcome]}</p>
                    <span className="flex items-center gap-1 text-xs font-medium">
                      {e.household_response === "confirmed" && <CheckCircle2 className="size-3.5 text-status-green" />}
                      {e.household_response === "disputed" && <AlertTriangle className="size-3.5 text-status-warn" />}
                      {customerResponse[e.household_response] ?? ""}
                    </span>
                  </div>
                  {d && <p className="text-xs text-muted-foreground">Xabaringiz: {disputeStatusLabel[d.status]}{d.resolution_note ? ` · ${d.resolution_note}` : ""}</p>}
                </li>
              );
            })}
          </ul>
          <div className="mt-3"><HouseTimeline requests={reqs} events={events} routes={routes} /></div>
        </Collapse>
        <Collapse title="Mening murojaatlarim" icon={<LifeBuoy className="size-4" />}>
          <HouseholdTicketList hid={hid} />
        </Collapse>
        <Collapse title="Qurilish va yirik chiqindi buyurtmasi" icon={<Truck className="size-4" />}>
          <SpecialOrders uid={uid} kind="household" defaultAddress={`${h.streets?.name ?? ""}, ${h.house_number}-uy`} />
        </Collapse>
        <Collapse title="Manzil va aloqa" icon={<MapPin className="size-4" />}>
          <dl className="grid gap-2 text-sm">
            <div><dt className="text-xs text-muted-foreground">Manzil</dt><dd>{h.streets?.name}, {h.house_number}-uy · {h.streets?.neighborhood}{h.streets?.is_demo ? " (namuna manzil)" : ""}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Yashovchilar</dt><dd>{h.resident_count} kishi</dd></div>
            <div><dt className="text-xs text-muted-foreground">Xizmat ko‘rsatuvchi</dt><dd>{h.streets?.is_demo ? "OlibKet demo xizmati" : "Hali sozlanmagan"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Xabarlar</dt><dd>Ilova ichida. Telegram va SMS hali ulanmagan.</dd></div>
          </dl>
        </Collapse>
        <Collapse title="Ko‘cha holati" icon={<Users className="size-4" />}>
          {street ? <p className="text-sm">Bugun ko‘changizdagi {street.active_households} xonadondan {street.demand_households} tasi chiqindi borligini bildirgan. Bu belgilangan yig‘ish vaqtiga ta’sir qilmaydi.</p> : <p className="text-sm text-muted-foreground">Ma’lumot yo‘q.</p>}
        </Collapse>
        <Collapse title="Namoyish rejimi" icon={<FlaskConical className="size-4" />}>
          <GuidedDemo />
        </Collapse>
      </div>

      <Sheet open={askAmount} onOpenChange={setAskAmount}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader><SheetTitle className="text-xl">Taxminan qancha?</SheetTitle><SheetDescription className="sr-only">Chiqindi miqdorini tanlang</SheetDescription></SheetHeader>
          {submit.isError && <p role="alert" className="px-4 text-destructive">{errorMessage(submit.error)}</p>}
          <div className="grid gap-3 p-4 pt-0">
            {(["one_bag", "two_to_three_bags", "more"] as const).map((a) => (
              <Button key={a} size="lg" variant="outline" className="h-14 justify-start text-lg" disabled={submit.isPending} onClick={() => submit.mutate(a)}>
                {submit.isPending && submit.variables === a ? <Loader2 className="animate-spin" /> : <Trash2 className="!size-5" />} {amountLabel[a]}
              </Button>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <HouseholdHelpDialog hid={hid} open={helpOpen} onOpenChange={setHelpOpen} requests={reqs} events={events} routes={routes} />

      <Dialog open={!!disputeFor} onOpenChange={(o) => !o && setDisputeFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nima bo‘ldi?</DialogTitle>
            <DialogDescription>Qisqacha yozing.</DialogDescription>
          </DialogHeader>
          {respond.isError && <p role="alert" className="text-destructive">{errorMessage(respond.error)}</p>}
          <Textarea aria-label="E’tiroz izohi" value={disputeText} onChange={(e) => setDisputeText(e.target.value)} placeholder="Masalan: qoplar hali eshik oldida" maxLength={500} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisputeFor(null)}>Bekor qilish</Button>
            <Button disabled={disputeText.trim().length < 5 || respond.isPending} onClick={() => disputeFor && respond.mutate({ id: disputeFor, response: "disputed", text: disputeText })}>
              {respond.isPending && <Loader2 className="animate-spin" />} Yuborish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Collapse({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <details className="group px-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 py-3 font-semibold">
        {icon}<span className="min-w-0 flex-1">{title}</span><ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

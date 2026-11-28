import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, CheckCircle2, History, Loader2, ThumbsDown, ThumbsUp, Trash2, Undo2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { ServiceTickets } from "@/components/olib/ServiceTickets";
import { HouseTimeline } from "@/components/olib/HouseTimeline";
import { AppShell, Section } from "@/components/olib/AppShell";
import { StatusBadge, deriveStatus } from "@/components/olib/StatusBadge";
import { useNotifications } from "@/components/olib/NotificationBell";
import { useRealtimeInvalidate } from "@/components/olib/realtime";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { amountLabel, errorMessage, fmtDateTime, fmtWindow, outcomeLabel, requestStatusLabel, responseLabel, disputeStatusLabel } from "@/lib/format";
import { thresholdCount } from "@/lib/demand";
import { routeNo, routeTimeliness } from "@/lib/timeliness";

export const Route = createFileRoute("/uy")({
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

const explain: Record<string, string> = {
  red: "Siz chiqindi borligini bildirgansiz. So‘rov ko‘cha talabiga qo‘shildi.",
  yellow: "Haydovchi chiqindi olib ketilganini qayd etdi. Iltimos, tasdiqlang.",
  green: "Siz olib ketilganini tasdiqlagansiz. Yangi chiqindi bo‘lsa, yana signal yuboring.",
  gray: "Hozir faol signal yoki tasdiqlangan natija yo‘q. Bu chiqindi yo‘q degani emas.",
  disputed: "E’tirozingiz dispetcherga yuborildi va ko‘rib chiqilmoqda.",
};

function HouseholdView({ uid, hid }: { uid: string; hid: string }) {
  const qc = useQueryClient();
  const key = ["household", hid];
  useRealtimeInvalidate(["waste_requests", "collection_events", "disputes", "routes"], [key, ["demand"]], true);
  const notif = useNotifications(uid);

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      await supabase.rpc("expire_confirmations");
      const [h, reqs, events, disputes, demand, routes] = await Promise.all([
        supabase.from("households").select("*, streets(name, neighborhood,is_demo,preparation_lead_minutes,preparation_instruction_confirmed)").eq("id", hid).single(),
        supabase.from("waste_requests").select("*").eq("household_id", hid).order("created_at", { ascending: false }).limit(20),
        supabase.from("collection_events").select("*, routes(planned_start_at, planned_end_at)").eq("household_id", hid).order("driver_recorded_at", { ascending: false }).limit(20),
        supabase.from("disputes").select("*").eq("household_id", hid).order("created_at", { ascending: false }),
        supabase.rpc("street_demand"),
        supabase.from("routes").select("*,route_streets(street_id)").order("created_at",{ascending:false}),
      ]);
      for (const r of [h, reqs, events, disputes, demand,routes]) if (r.error) throw r.error;
      if(!h.data)throw new Error("Xonadon topilmadi");
      const street = (demand.data ?? []).find((d) => d.street_id === h.data.street_id) ?? null;
      return { h: h.data, reqs: reqs.data ?? [], events: events.data ?? [], disputes: disputes.data ?? [], street, routes:(routes.data??[]).filter(r=>r.route_streets.some(s=>s.street_id===h.data.street_id)) };
    },
  });

  const [askAmount, setAskAmount] = useState(false);
  const [disputeFor, setDisputeFor] = useState<string | null>(null);
  const [disputeText, setDisputeText] = useState("");

  const submit = useMutation({
    mutationFn: async (amount: "one_bag" | "two_to_three_bags" | "more") => {
      const { error } = await supabase.rpc("submit_waste_request", { p_household: hid, p_amount: amount });
      if (error) throw error;
    },
    onSuccess: () => { setAskAmount(false); toast.success("Signal yuborildi. Dispetcher ko‘changiz talabini ko‘radi."); qc.invalidateQueries({ queryKey: key }); },
    onError: (e, v) => toast.error(errorMessage(e), { action: { label: "Qayta urinish", onClick: () => submit.mutate(v) } }),
  });
  const withdraw = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc("withdraw_waste_request", { p_request: id }); if (error) throw error; },
    onSuccess: () => { toast.success("So‘rov bekor qilindi"); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const respond = useMutation({
    mutationFn: async (v: { id: string; response: "confirmed" | "disputed"; text?: string }) => {
      const { error } = await supabase.rpc("respond_collection", { p_event: v.id, p_response: v.response, p_description: v.text ?? "" });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.response === "confirmed" ? "Rahmat! Olib ketilgani tasdiqlandi." : "E’tirozingiz yuborildi.");
      setDisputeFor(null); setDisputeText("");
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e, v) => toast.error(errorMessage(e), { action: { label: "Qayta urinish", onClick: () => respond.mutate(v) } }),
  });

  if (q.isLoading) return <div className="grid h-60 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  if (q.isError || !q.data) return <Section title="Xatolik"><p className="text-sm text-destructive">{errorMessage(q.error)}</p><Button className="mt-3" onClick={() => q.refetch()}>Qayta yuklash</Button></Section>;

  const { h, reqs, events, disputes, street,routes } = q.data;
  const active = reqs.find((r) => ["open", "assigned", "awaiting_confirmation", "disputed"].includes(r.status)) ?? null;
  const latest = events[0] ?? null;
  const openDispute = disputes.some((d) => d.status !== "resolved");
  const status = deriveStatus({ activeRequestStatus: active?.status ?? null, latestEventResponse: latest?.household_response ?? null, hasOpenDispute: openDispute });
  const pendingEvent = events.find((e) => e.household_response === "pending");
  const reportable = events.filter((e) => ["no_response", "not_applicable"].includes(e.household_response) && !disputes.some((d) => d.collection_event_id === e.id)).slice(0, 3);
  const threshold = street ? thresholdCount(street.active_households, street.demand_threshold_percent) : 0;

  return (
    <div className="space-y-5">
      <GuidedDemo />
      <div className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-[var(--shadow-card)]">
        <p className="text-sm opacity-80">Mening uyim</p>
        <h1 className="font-display text-2xl font-extrabold">{h.streets?.name}, {h.house_number}-uy</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm opacity-80"><Users className="size-4" /> {h.resident_count} kishi · {h.streets?.neighborhood}</p>
      </div>

      {h.streets?.is_demo&&<p className="text-xs font-medium text-status-warn">Demo hudud — manzillar va koordinatalar namuna uchun.</p>}
      <div className="border-l-4 border-primary bg-accent/40 p-4" data-demo="routes" id="reyslar">
        <h2 className="font-display text-xl font-bold">Keyingi olib ketish</h2>
        {street?.next_route_start?<>
          <p className="mt-2 text-lg font-semibold">{fmtWindow(street.next_route_start,street.next_route_end)}</p>
          <p className="mt-1 text-sm">{street.next_route_status==='delayed'?'Yig‘ish kechikmoqda.':street.next_route_status==='in_progress'?'Haydovchi yo‘lga chiqdi.':'Holat: reys tasdiqlangan'}</p>
          {(()=>{const nr=routes.find(r=>r.id===street.next_route_id);const served=events.some(e=>e.route_id===street.next_route_id);const covered=!!active&&active.assigned_route_id===street.next_route_id;const overdue=nr?routeTimeliness(nr).overdue:false;return <>
            {nr&&<p className="text-sm text-muted-foreground">{routeNo(nr.route_number)}</p>}
            <p className="mt-1 text-sm font-medium" data-testid="coverage">{!active?(served?'Bu reysda xonadoningiz allaqachon qayd etilgan.':'Hozir faol so‘rovingiz yo‘q — reys ko‘changizga keladi.'):covered?'Joriy so‘rovingiz shu reysga kiritilgan.':served?'Bu reysda xonadoningiz allaqachon qayd etilgan. Yangi so‘rovingiz keyingi yig‘ishga qoladi.':'Ko‘changizda reys mavjud, ammo yangi so‘rovingiz hali unga biriktirilmagan.'}</p>
            {overdue&&<p className="text-sm text-status-warn">Va’da qilingan vaqt o‘tdi. Dispetcher yangi vaqtni tasdiqlashi kutilmoqda.</p>}
          </>;})()}
          {street.next_route_status==='delayed'&&<p className="text-sm text-status-warn">{routes.find(r=>r.id===street.next_route_id)?.delay_reason} · Yangi tasdiqlangan vaqt kutilmoqda.</p>}
          {h.streets?.preparation_instruction_confirmed&&street.next_route_status!=='delayed'&&<p className="mt-2 text-sm">Chiqindini {fmtDateTime(new Date(new Date(street.next_route_start).getTime()-h.streets.preparation_lead_minutes*60000).toISOString())} gacha kelishilgan yig‘ish joyiga chiqaring.</p>}
        </>:<><p className="mt-2 font-medium">Hozircha rejalashtirilmagan.</p><p className="mt-1 text-sm text-muted-foreground">Ko‘cha talabi: {street?.demand_households??0}/{street?.active_households??0}. Reys tasdiqlangach bildirishnoma yuboriladi.</p></>}
      </div>
      <div data-demo="signal"><Section title="Joriy holat">
        <StatusBadge status={status} size="lg" />
        <p className="mt-3 text-sm text-muted-foreground">{explain[status]}</p>
        {status === "green" && h.last_household_confirmed_collection_at && (
          <p className="mt-1 text-sm">Tasdiqlangan vaqt: <strong>{fmtDateTime(h.last_household_confirmed_collection_at)}</strong></p>
        )}
        {active && <p className="mt-2 text-sm">So‘rov: {amountLabel[active.estimated_amount]} · {requestStatusLabel[active.status]} · {fmtDateTime(active.created_at)}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="lg" className="h-14 flex-1 text-base" disabled={!!active || submit.isPending} onClick={() => setAskAmount(true)}>
            <Trash2 className="!size-5" /> Chiqindi bor
          </Button>
          {active?.status === "open" && !active.assigned_route_id && (
            <Button size="lg" variant="outline" className="h-14" disabled={withdraw.isPending} onClick={() => withdraw.mutate(active.id)}><Undo2 /> Bekor qilish</Button>
          )}
        </div>
        {active && <p className="mt-2 text-xs text-muted-foreground">Faol so‘rov bor — takroriy signal yuborib bo‘lmaydi.</p>}
      {active?.assigned_route_id&&<p className="mt-2 text-xs text-muted-foreground">So‘rov reysga biriktirilgan — endi uni bekor qilib bo‘lmaydi. Muammo bo‘lsa murojaat yuboring.</p>}
      {[submit.error,withdraw.error,respond.error].filter(Boolean).map((e,i)=><p key={i} role="alert" className="text-sm text-destructive">{errorMessage(e)}</p>)}
      </Section></div>
      {pendingEvent && (
        <div className="rounded-xl border-2 border-status-yellow/40 bg-status-yellow-soft p-5" role="region" aria-label="Tasdiqlash" data-demo="confirmation" id="tasdiqlash">
          <h2 className="font-display text-lg font-bold">Chiqindingiz olib ketildimi?</h2>
          <p className="mt-1 text-sm text-muted-foreground">Haydovchi {fmtDateTime(pendingEvent.driver_recorded_at)} da olib ketilganini qayd etdi. 72 soat ichida javob bering.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button size="lg" disabled={respond.isPending} onClick={() => respond.mutate({ id: pendingEvent.id, response: "confirmed" })}>
              {respond.isPending ? <Loader2 className="animate-spin" /> : <ThumbsUp />} Ha, olib ketildi
            </Button>
            <Button size="lg" variant="outline" disabled={respond.isPending} onClick={() => setDisputeFor(pendingEvent.id)}><ThumbsDown /> Yo‘q, olinmadi</Button>
          </div>
        </div>
      )}

      <HouseTimeline requests={reqs} events={events} routes={routes}/>
      <ServiceTickets hid={hid}/>

      <Section title="Mening manzilim">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Manzil</dt><dd>{h.streets?.name}, {h.house_number}-uy · {h.streets?.neighborhood}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Yashovchilar</dt><dd>{h.resident_count} kishi</dd></div>
          <div><dt className="text-xs text-muted-foreground">Xizmat ko‘rsatuvchi tashkilot</dt><dd>{h.streets?.is_demo?'OlibKet demo xizmati (sintetik)':'Hali sozlanmagan'}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Qo‘llab-quvvatlash aloqasi</dt><dd>Aloqa raqami sozlanmagan — “Muammo haqida xabar berish” orqali murojaat qiling.</dd></div>
          <div><dt className="text-xs text-muted-foreground">Bildirishnoma kanali</dt><dd>Ilova ichida: faol · Telegram/SMS: ulanmagan</dd></div>
        </dl>
      </Section>
      <div className="grid gap-5 sm:grid-cols-2">
        <Section title="Ko‘cha talabi">
          {street ? (
            <>
              <p className="font-display text-3xl font-extrabold">{street.demand_households} / {street.active_households} <span className="text-base font-medium text-muted-foreground">xonadon</span></p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full bg-primary" style={{ width: `${Math.min(100, (street.demand_households / Math.max(1, street.active_households)) * 100)}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Rejalashtirish chegarasi: {threshold} xonadon ({street.demand_threshold_percent}%)</p>
            </>
          ) : <p className="text-sm text-muted-foreground">Ma’lumot yo‘q</p>}
        </Section>
      </div>

      <div data-demo="notifications"><Section title="So‘nggi bildirishnomalar">
        {(notif.data ?? []).slice(0, 4).map((n) => (
          <div key={n.id} className="border-b py-2 last:border-0">
            <p className="text-sm font-medium">{n.title}</p>
            <p className="text-sm text-muted-foreground">{n.body}</p>
            <p className="text-xs text-muted-foreground">{fmtDateTime(n.created_at)}</p>
          </div>
        ))}
        {(notif.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Bildirishnoma yo‘q</p>}
      </Section></div>

      <Section title="Oldingi xizmat tarixi" action={<History className="size-4 text-muted-foreground" />}>
        {events.length === 0 && <p className="text-sm text-muted-foreground">Hali yozuv yo‘q</p>}
        <ul className="divide-y">
          {events.map((e) => {
            const d = disputes.find((x) => x.collection_event_id === e.id);
            return (
              <li key={e.id} className="py-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{outcomeLabel[e.driver_outcome]}</p>
                    <p className="text-xs text-muted-foreground">Haydovchi qayd etdi: {fmtDateTime(e.driver_recorded_at)}</p>
                    {e.driver_note && <p className="text-xs text-muted-foreground">Izoh: {e.driver_note}</p>}
                  </div>
                  <span className="flex items-center gap-1 text-xs font-medium">
                    {e.household_response === "confirmed" && <CheckCircle2 className="size-3.5 text-status-green" />}
                    {e.household_response === "disputed" && <AlertTriangle className="size-3.5 text-status-warn" />}
                    {responseLabel[e.household_response]}
                  </span>
                </div>
                {e.household_responded_at && <p className="text-xs text-muted-foreground">Javob: {fmtDateTime(e.household_responded_at)}</p>}
                {d && <p className="mt-1 text-xs">E’tiroz: “{d.description}” — {disputeStatusLabel[d.status]}{d.resolution_note ? ` · ${d.resolution_note}` : ""}</p>}
                {reportable.some((r) => r.id === e.id) && (
                  <Button variant="link" size="sm" className="h-auto px-0" onClick={() => setDisputeFor(e.id)}>Muammo haqida xabar berish</Button>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <Dialog open={askAmount} onOpenChange={setAskAmount}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Taxminan qancha chiqindi?</DialogTitle>
            <DialogDescription>Bu dispetcherga rejalashtirishda yordam beradi.</DialogDescription>
          </DialogHeader>
          {submit.isError&&<p role="alert" className="text-destructive">{errorMessage(submit.error)}</p>}
          <div className="grid gap-2">
            {(["one_bag", "two_to_three_bags", "more"] as const).map((a) => (
              <Button key={a} size="lg" variant="outline" className="justify-start" disabled={submit.isPending} onClick={() => submit.mutate(a)}>
                {submit.isPending && submit.variables === a ? <Loader2 className="animate-spin" /> : <Trash2 />} {amountLabel[a]}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!disputeFor} onOpenChange={(o) => !o && setDisputeFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nima bo‘ldi?</DialogTitle>
            <DialogDescription>Qisqacha tushuntiring. E’tiroz haydovchi va dispetcherga yuboriladi.</DialogDescription>
          </DialogHeader>
          {respond.isError&&<p role="alert" className="text-destructive">{errorMessage(respond.error)}</p>}
          <Textarea aria-label="E’tiroz izohi" value={disputeText} onChange={(e) => setDisputeText(e.target.value)} placeholder="Masalan: chiqindi qoplari hali ham eshik oldida" maxLength={500} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisputeFor(null)}>Bekor qilish</Button>
            <Button disabled={disputeText.trim().length < 5 || respond.isPending} onClick={() => disputeFor && respond.mutate({ id: disputeFor, response: "disputed", text: disputeText })}>
              {respond.isPending && <Loader2 className="animate-spin" />} E’tiroz yuborish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

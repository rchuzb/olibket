import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, Section } from "@/components/olib/AppShell";
import { OrderFacts, OrderPhotos, OrderTracker, loadOrders, useOrderAction, type SpecialEvent, type SpecialOrder } from "@/components/olib/SpecialOrders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { datasetSchema } from "@/lib/copilot";
import { errorMessage, fmtDateTime, fmtSum, tashkentLocalToIso } from "@/lib/format";
import { localDay } from "@/lib/operations";
import { orderNo, specialStatuses, specialWasteTypes, tariffOn, tonnageCost, usableKg, vehicleFit, type FitVehicle } from "@/lib/services";

export const Route = createFileRoute("/maxsus-buyurtmalar")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Maxsus chiqindi buyurtmalari — OlibKet" },
      { name: "description", content: "Qurilish va yirik gabaritli chiqindi buyurtmalari: narx taklifi, mashina biriktirish va kuzatuv." },
      { property: "og:title", content: "Maxsus chiqindi buyurtmalari — OlibKet" },
      { property: "og:description", content: "Narx taklifi, mos mashina biriktirish va buyurtma holati." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Orders />}</AppShell>,
});

type Vehicle = FitVehicle & { id: string };
const OPEN = ["submitted", "quoted", "accepted", "scheduled", "in_progress"];

function Orders() {
  const [show, setShow] = useState<"open" | "closed">("open");
  const q = useQuery({
    queryKey: ["special-orders", "staff"],
    queryFn: async () => {
      const [list, vehicles, tariffs, businesses, dataset] = await Promise.all([
        loadOrders((b) => b),
        supabase.from("vehicles").select("id,display_name,operational_status,supported_waste,payload_capacity_kg,safety_margin_percent,current_load_kg").order("display_name"),
        supabase.from("tariffs").select("category,amount_uzs,effective_from,effective_to"),
        supabase.from("business_accounts").select("id,name"),
        supabase.rpc("ai_dispatch_dataset"),
      ]);
      if (vehicles.error) throw vehicles.error;
      if (tariffs.error) throw tariffs.error;
      if (dataset.error) throw dataset.error;
      return { ...list, vehicles: vehicles.data, tariffs: tariffs.data, businesses: businesses.data ?? [], drivers: datasetSchema.parse(dataset.data).drivers };
    },
  });
  if (q.isLoading) return <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />;
  if (q.isError || !q.data) return <p role="alert" className="text-destructive">{errorMessage(q.error)} <Button variant="outline" onClick={() => q.refetch()}>Qayta urinish</Button></p>;
  const { orders, events, vehicles, tariffs, businesses, drivers } = q.data;
  const open = orders.filter((o) => OPEN.includes(o.status));
  const list = show === "open" ? open : orders.filter((o) => !OPEN.includes(o.status));
  const today = localDay(new Date().toISOString());
  const special = tariffOn(tariffs, "special_waste_tonne", today);
  const legal = tariffOn(tariffs, "legal_entity_tonne", today);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Maxsus chiqindi buyurtmalari</h1>
        <p className="mt-1 text-sm text-muted-foreground">Qurilish va yirik gabaritli chiqindi. Narx taklifini siz belgilaysiz; mashina faqat mijoz narxni qabul qilgandan keyin va faqat mos, soz transportga biriktiriladi.</p>
      </div>
      <div className="flex gap-2" role="tablist" aria-label="Buyurtmalar filtri">
        <Button role="tab" aria-selected={show === "open"} variant={show === "open" ? "default" : "outline"} size="sm" onClick={() => setShow("open")}>Ochiq — {open.length}</Button>
        <Button role="tab" aria-selected={show === "closed"} variant={show === "closed" ? "default" : "outline"} size="sm" onClick={() => setShow("closed")}>Yopilgan — {orders.length - open.length}</Button>
      </div>
      <Section title={show === "open" ? "Ochiq buyurtmalar" : "Yopilgan buyurtmalar"}>
        {list.length === 0 ? <p className="text-sm text-muted-foreground">Bu ro‘yxatda buyurtma yo‘q.</p> : (
          <ul className="space-y-3">
            {list.map((o) => {
              const ref = special ?? legal;
              return (
                <li key={o.id} className="space-y-3 rounded-xl border bg-card p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{orderNo(o.order_number)}{o.is_demo ? " · DEMO" : ""} — {specialWasteTypes[o.waste_type] ?? o.waste_type}</p>
                      <p className="text-sm text-muted-foreground">{o.customer_kind === "business" ? `Biznes: ${businesses.find((b) => b.id === o.business_id)?.name ?? "mijoz"}` : "Xonadon"}</p>
                    </div>
                    <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">{specialStatuses[o.status] ?? o.status}</span>
                  </div>
                  <p className="text-sm">{o.description}</p>
                  <OrderFacts o={o} />
                  <OrderPhotos paths={o.photo_paths} />
                  {o.quote_uzs !== null && <p className="text-sm">Narx taklifi: <span className="font-semibold">{fmtSum(o.quote_uzs)}</span> (QQSsiz){o.quote_note ? ` — ${o.quote_note}` : ""}</p>}
                  {o.vehicle_id && <p className="text-sm">Transport: {vehicles.find((v) => v.id === o.vehicle_id)?.display_name ?? "—"} · haydovchi: {drivers.find((d) => d.id === o.driver_id)?.full_name || "—"} · {fmtDateTime(o.scheduled_at)}</p>}
                  {o.status === "completed" && <p className="text-sm">Olib ketildi: {o.actual_weight_kg} kg · {fmtDateTime(o.completed_at)}</p>}
                  <OrderTracker order={o} events={events.filter((e: SpecialEvent) => e.order_id === o.id)} />
                  {["submitted", "quoted"].includes(o.status) && (
                    <QuoteForm o={o} hint={ref ? `Ma’lumot uchun: ${(o.est_weight_kg / 1000).toLocaleString("uz-UZ")} t × ${fmtSum(ref.amount_uzs)}/t = ${fmtSum(tonnageCost(o.est_weight_kg, ref.amount_uzs))} (${special ? "maxsus chiqindi tarifi" : "yuridik shaxslar tarifi; maxsus chiqindi uchun alohida tarif kiritilmagan"}, QQSsiz). Yakuniy narxni o‘zingiz belgilaysiz.` : "Amaldagi tarif topilmadi — narxni o‘zingiz belgilang."} />
                  )}
                  {["accepted", "scheduled"].includes(o.status) && <AssignForm o={o} vehicles={vehicles} drivers={drivers} />}
                  {OPEN.includes(o.status) && <StaffClose o={o} />}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

function QuoteForm({ o, hint }: { o: SpecialOrder; hint: string }) {
  const [amount, setAmount] = useState(o.quote_uzs?.toString() ?? "");
  const [note, setNote] = useState(o.quote_note ?? "");
  const act = useOrderAction();
  return (
    <form className="grid gap-3 border-t pt-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto]" onSubmit={(e) => { e.preventDefault(); act.mutate({ id: o.id, action: "quote", data: { amount_uzs: amount, note } }); }}>
      <div className="space-y-1"><Label htmlFor={`q-${o.id}`}>Narx, so‘m (QQSsiz)</Label><Input id={`q-${o.id}`} inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`qn-${o.id}`}>Izoh (ixtiyoriy)</Label><Input id={`qn-${o.id}`} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="flex items-end"><Button type="submit" disabled={act.isPending || !(Number(amount) > 0)}>{o.status === "quoted" ? "Narxni yangilash" : "Narx taklif qilish"}</Button></div>
      <p className="text-xs text-muted-foreground sm:col-span-3">{hint}</p>
    </form>
  );
}

function AssignForm({ o, vehicles, drivers }: { o: SpecialOrder; vehicles: Vehicle[]; drivers: { id: string; full_name: string }[] }) {
  const fits = vehicles.map((v) => ({ v, why: vehicleFit(o, v) }));
  const [vehicle, setVehicle] = useState(o.vehicle_id ?? fits.find((x) => x.why === null)?.v.id ?? "");
  const [driver, setDriver] = useState(o.driver_id ?? drivers[0]?.id ?? "");
  const [at, setAt] = useState("");
  const act = useOrderAction();
  const none = fits.every((x) => x.why !== null);
  return (
    <form className="grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); act.mutate({ id: o.id, action: "assign", data: { vehicle_id: vehicle, driver_id: driver, scheduled_at: tashkentLocalToIso(at) } }); }}>
      <div className="space-y-1"><Label>Transport</Label>
        <Select value={vehicle} onValueChange={setVehicle}><SelectTrigger aria-label="Maxsus buyurtma transporti"><SelectValue placeholder="Tanlang" /></SelectTrigger><SelectContent>
          {fits.map(({ v, why }) => <SelectItem key={v.id} value={v.id} disabled={why !== null}>{v.display_name} — {why ?? `mos, ${usableKg(v)} kg gacha`}</SelectItem>)}
        </SelectContent></Select>
      </div>
      <div className="space-y-1"><Label>Haydovchi</Label>
        <Select value={driver} onValueChange={setDriver}><SelectTrigger aria-label="Maxsus buyurtma haydovchisi"><SelectValue placeholder="Tanlang" /></SelectTrigger><SelectContent>
          {drivers.map((d) => <SelectItem key={d.id} value={d.id}>{d.full_name || "Haydovchi"}</SelectItem>)}
        </SelectContent></Select>
      </div>
      <div className="space-y-1"><Label htmlFor={`at-${o.id}`}>Kelish vaqti (Toshkent)</Label><Input id={`at-${o.id}`} type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} /></div>
      <div className="flex items-end"><Button type="submit" disabled={act.isPending || !vehicle || !driver || !at}>{o.status === "scheduled" ? "Qayta biriktirish" : "Mashina biriktirish"}</Button></div>
      {none && <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-4">Bu buyurtmaga mos transport yo‘q: chiqindi turi, sig‘im yoki soz holat mos kelmaydi.</p>}
    </form>
  );
}

function StaffClose({ o }: { o: SpecialOrder }) {
  const [reason, setReason] = useState("");
  const [kg, setKg] = useState("");
  const act = useOrderAction(() => setReason(""));
  return (
    <details className="border-t pt-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground">Boshqa amallar</summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        {o.status === "scheduled" && <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: o.id, action: "start" })}>Boshlandi deb belgilash</Button>}
        {o.status === "in_progress" && (
          <>
            <div className="space-y-1"><Label htmlFor={`sk-${o.id}`}>Haqiqiy og‘irlik, kg</Label><Input id={`sk-${o.id}`} inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} /></div>
            <Button variant="outline" disabled={act.isPending || !(Number(kg) > 0)} onClick={() => act.mutate({ id: o.id, action: "complete", data: { actual_weight_kg: kg } })}>Bajarildi deb belgilash</Button>
          </>
        )}
        <div className="min-w-0 flex-1 space-y-1"><Label htmlFor={`sc-${o.id}`}>Bekor qilish sababi</Label><Input id={`sc-${o.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <Button variant="outline" disabled={act.isPending || reason.trim().length < 3} onClick={() => act.mutate({ id: o.id, action: "cancel", data: { note: reason } })}>Bekor qilish</Button>
      </div>
    </details>
  );
}

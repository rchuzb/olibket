import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertOctagon, AlertTriangle, ArrowDown, ArrowUp, CalendarPlus, ClipboardList, Clock, FlaskConical, Gavel, List, Loader2,
  Map as MapIcon, RotateCcw, Route as RouteIcon, Timer, Trash2, Truck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ExecutionPanel } from "@/components/olib/ExecutionPanel";
import { ServiceTickets } from "@/components/olib/ServiceTickets";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { AppShell, Section } from "@/components/olib/AppShell";
import { StatusBadge, deriveStatus, type HouseStatus } from "@/components/olib/StatusBadge";
import { HouseMap, type MapHouse } from "@/components/olib/HouseMap";
import { useRealtimeInvalidate } from "@/components/olib/realtime";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { recommend, thresholdCount, nearbyStreets, type StreetDemandRow } from "@/lib/demand";
import {
  amountLabel, daysSince, disputeStatusLabel, errorMessage, fmtDateTime, fmtWindow, isoToTashkentLocal, outcomeLabel, responseLabel, routeStatusLabel, tashkentLocalToIso,
} from "@/lib/format";

export const Route = createFileRoute("/dispetcher")({
  head: () => ({
    meta: [
      { title: "Dispetcher boshqaruvi — OlibKet" },
      { name: "description", content: "Ko‘cha talabi, yo‘nalishlar, e’tirozlar va demo boshqaruvi." },
      { property: "og:title", content: "Dispetcher boshqaruvi — OlibKet" },
      { property: "og:description", content: "Ko‘cha talabi va yo‘nalishlarni boshqarish." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Dispatcher />}</AppShell>,
});

const KEYS = [["disp-summary"], ["demand"], ["disp-houses"], ["disp-routes"], ["disp-disputes"]];

function Dispatcher() {
  const qc = useQueryClient();
  useRealtimeInvalidate(["waste_requests", "collection_events", "routes", "disputes"], KEYS, true);
  const invalidate = () => KEYS.forEach((k) => qc.invalidateQueries({ queryKey: k }));

  const summary = useQuery({
    queryKey: ["disp-summary"],
    queryFn: async () => {
      await supabase.rpc("expire_confirmations");
      const { data, error } = await supabase.rpc("dispatcher_summary");
      if (error) throw error;
      return data as Record<string, number>;
    },
  });
  const demand = useQuery({
    queryKey: ["demand"],
    queryFn: async () => { const { data, error } = await supabase.rpc("street_demand"); if (error) throw error; return data as StreetDemandRow[]; },
  });
  const houses = useQuery({
    queryKey: ["disp-houses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("households")
        .select("id, street_id, house_number, resident_count, latitude, longitude, last_household_confirmed_collection_at, waste_requests(id,status, created_at, estimated_amount), collection_events(household_response, driver_outcome, driver_recorded_at), disputes(status)")
        .eq("active", true);
      if (error) throw error;
      return data ?? [];
    },
  });

  const [scheduleFor, setScheduleFor] = useState<string[] | null>(null);
  const [streetFilter,setStreetFilter] = useState("all");
  const [detail,setDetail] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "map">("list");

  const s = summary.data;
  const cards: { label: string; value: number | undefined; Icon: typeof Trash2 }[] = [
    { label: "Ochiq so‘rovlar", value: s?.["open_requests"], Icon: Trash2 },
    { label: "Rejalashtirish kerak bo‘lgan ko‘chalar", value: demand.data?.filter((d) => recommend(d).recommended && !d.next_route_id).length, Icon: ClipboardList },
    { label: "Rejalashtirilgan yo‘nalishlar", value: s?.["scheduled_routes"], Icon: RouteIcon },
    { label: "Tasdiq kutilayotganlar", value: s?.["pending_confirmations"], Icon: Clock },
    { label: "Ochiq e’tirozlar", value: s?.["open_disputes"], Icon: Gavel },
    { label: "Kechikayotgan yo‘nalishlar", value: s?.["delayed_routes"], Icon: AlertOctagon },
  ];

  const allHouseRows = useMemo(() => (houses.data ?? []).map((h) => {
    const active = h.waste_requests.find((w) => ["open", "assigned", "awaiting_confirmation", "disputed"].includes(w.status));
    const latest = [...h.collection_events].sort((a, b) => b.driver_recorded_at.localeCompare(a.driver_recorded_at))[0];
    const status: HouseStatus = deriveStatus({ activeRequestStatus: active?.status ?? null, latestEventResponse: latest?.household_response ?? null, hasOpenDispute: h.disputes.some((d) => d.status !== "resolved") });
    return { ...h, active, latest, status };
  }).sort((a, b) => Number(a.house_number) - Number(b.house_number)), [houses.data]);

  const houseRows = allHouseRows.filter(h=>streetFilter==='all'||h.street_id===streetFilter);
  const mapHouses: MapHouse[] = houseRows.flatMap(h => {
    if(h.latitude == null || h.longitude == null) return [];
    const d=demand.data?.find(s=>s.street_id===h.street_id);
    return [{id:h.id,label:h.house_number,street:d?.name??'Ko‘cha',lat:h.latitude,lng:h.longitude,status:h.status,detail:h.active?`So‘rov: ${daysSince(h.active.created_at)} kun oldin`:'Faol so‘rov yo‘q',amount:h.active?amountLabel[h.active.estimated_amount]??'—':'—',window:d?.next_route_id?fmtWindow(d.next_route_start,d.next_route_end):'Rejalashtirilmagan'}];
  });
  const detailHouse=allHouseRows.find(h=>h.id===detail);

  return (
    <div className="space-y-6">
      <GuidedDemo />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold">Dispetcher boshqaruvi</h1>
          <p className="text-sm text-muted-foreground">Ma’lumotlar real vaqtda yangilanadi · Asia/Tashkent vaqti</p>
        </div>
      </div>

      <ExecutionPanel onSchedule={street=>setScheduleFor([street])}/>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map(({ label, value, Icon }) => (
          <div key={label} className="rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
            <Icon className="size-4 text-primary" aria-hidden />
            <p className="mt-2 font-display text-3xl font-extrabold" data-testid={`card-${label}`}>{value ?? (summary.isError ? "!" : "…")}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div data-demo="demand"><Section title="Ko‘cha talabi va tavsiyalar">
        <p className="mb-3 text-xs text-muted-foreground">15 kun — pilot kutish sozlamasi, qonuniy me’yor emas. Avvalroq berilgan va’da ustuvor.</p>
        {demand.isLoading && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
        {demand.isError && <p className="text-sm text-destructive">{errorMessage(demand.error)}</p>}
        {demand.data?.length === 0 && <p className="text-sm text-muted-foreground">Faol ko‘chalar yo‘q</p>}
        <div className="space-y-3">
          {[...(demand.data ?? [])].sort((a, b) => recommend(a).priority - recommend(b).priority).map((d) => {
            const rec = recommend(d);
            const th = thresholdCount(d.active_households, d.demand_threshold_percent);
            return (
              <div key={d.street_id} className={`rounded-lg border p-4 ${rec.recommended ? "border-primary/50 bg-accent/40" : ""}`}>
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <p className="font-semibold">{d.name}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                      <div><dt className="text-xs text-muted-foreground">Talab</dt><dd className="font-display text-xl font-extrabold" data-testid="street-demand">{d.demand_households} / {d.active_households} xonadon</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Chegara</dt><dd>{th} xonadon ({d.demand_threshold_percent}%)</dd></div>
                      <div><dt className="text-xs text-muted-foreground">So‘rovlar soni</dt><dd>{d.request_count} (rejasiz: {d.unscheduled_households})</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Eng eski so‘rov</dt><dd>{d.oldest_open_at ? `${daysSince(d.oldest_open_at)} kun (${fmtDateTime(d.oldest_open_at)})` : "—"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Mavjud jadval</dt><dd>{d.next_route_id ? `${fmtWindow(d.next_route_start, d.next_route_end)} · ${routeStatusLabel[d.next_route_status ?? ""]}` : "Yo‘q"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Oxirgi yig‘ish</dt><dd>{d.last_completed_collection_at ? fmtDateTime(d.last_completed_collection_at) : "Oldingi yig‘ish vaqti noma’lum"}</dd></div>
                    </dl>
                    {rec.reasons.length > 0 && (
                      <ul className="mt-3 space-y-1">
                        {rec.reasons.map((r) => <li key={r} className="flex items-start gap-1.5 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warn" /> {r}</li>)}
                      </ul>
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-2 lg:items-end">
                    {rec.recommended && <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Yig‘ish tavsiya etiladi</span>}
                    <Button disabled={!!d.next_route_id || d.unscheduled_households === 0 && !rec.recommended} onClick={() => setScheduleFor([d.street_id])}>
                      <CalendarPlus /> Rejalashtirish
                    </Button>
                    {nearbyStreets(d,demand.data??[]).map(n=><p key={n.street_id} className="text-xs text-muted-foreground">{n.name}: Yaqin ko‘cha — shu yo‘nalishga qo‘shish mumkin.</p>)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Section></div>

      <Section title="Xonadonlar" action={
        <Tabs value={view} onValueChange={(v) => setView(v as "list" | "map")}>
          <TabsList><TabsTrigger value="list"><List className="size-4" /> Ro‘yxat</TabsTrigger><TabsTrigger value="map"><MapIcon className="size-4" /> Xarita</TabsTrigger></TabsList>
        </Tabs>
      }>
        <p className="mb-3 font-semibold text-status-warn">Demo hudud — manzillar va koordinatalar namuna uchun.</p>
        <Select value={streetFilter} onValueChange={setStreetFilter}><SelectTrigger className="mb-3 w-full sm:w-72" aria-label="Ko‘cha filtri"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Barcha ko‘chalar</SelectItem>{demand.data?.map(d=><SelectItem key={d.street_id} value={d.street_id}>{d.name}</SelectItem>)}</SelectContent></Select>
        <div className="mb-3 flex flex-wrap gap-2" aria-label="Holat belgilari">
          {(["red", "yellow", "green", "gray", "disputed"] as const).map((st) => <StatusBadge key={st} status={st} />)}
        </div>
        <Tabs value={view}>
          <TabsContent value="list">
            {houses.isError && <p className="text-sm text-destructive">{errorMessage(houses.error)}</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Ko‘cha / uy</th><th className="pr-3">Holat</th><th className="pr-3">So‘rov</th><th className="pr-3">Oxirgi haydovchi yozuvi</th><th>Xonadon tasdig‘i</th></tr></thead>
                <tbody>
                  {houseRows.map((h) => (
                    <tr key={h.id} className="border-b last:border-0" data-testid={`house-${h.house_number}`}>
                      <td className="py-2 pr-3 font-semibold"><Button variant="link" onClick={()=>setDetail(h.id)}>{demand.data?.find(s=>s.street_id===h.street_id)?.name}, {h.house_number}-uy</Button></td>
                      <td className="pr-3"><StatusBadge status={h.status} /></td>
                      <td className="pr-3">{h.active ? `${daysSince(h.active.created_at)} kun oldin` : "—"}</td>
                      <td className="pr-3">{h.latest ? `${outcomeLabel[h.latest.driver_outcome]} · ${fmtDateTime(h.latest.driver_recorded_at)}` : "—"}</td>
                      <td>{h.latest ? responseLabel[h.latest.household_response] : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>
          <TabsContent value="map">{view === "map" && <HouseMap houses={mapHouses} onOpen={setDetail} />}</TabsContent>
        </Tabs>
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <div id="reyslar" data-demo="routes"><RoutesPanel onChange={invalidate} /></div>
        <DisputesPanel onChange={invalidate} />
      </div>

      <ServiceTickets onSchedule={street=>setScheduleFor([street])}/>
      <DemoControls onChange={()=>{invalidate();qc.invalidateQueries();}} />

      <Dialog open={!!detailHouse} onOpenChange={o=>!o&&setDetail(null)}><DialogContent><DialogHeader><DialogTitle>{demand.data?.find(s=>s.street_id===detailHouse?.street_id)?.name}, {detailHouse?.house_number}-uy</DialogTitle><DialogDescription>Operatsion tafsilotlar · moliyaviy ma’lumot ko‘rsatilmaydi.</DialogDescription></DialogHeader>{detailHouse&&<div className="space-y-3"><StatusBadge status={detailHouse.status}/><p>So‘rov: {detailHouse.active?`${amountLabel[detailHouse.active.estimated_amount]} · ${fmtDateTime(detailHouse.active.created_at)}`:'Faol so‘rov yo‘q'}</p><p>Haydovchi: {detailHouse.latest?outcomeLabel[detailHouse.latest.driver_outcome]:'Yozuv yo‘q'}</p><Button onClick={()=>{setScheduleFor([detailHouse.street_id]);setDetail(null);}} disabled={!!demand.data?.find(s=>s.street_id===detailHouse.street_id)?.next_route_id}>Qayta yig‘ishni rejalashtirish</Button></div>}</DialogContent></Dialog>
      {scheduleFor && demand.data && (
        <ScheduleDialog initial={scheduleFor} streets={demand.data} onClose={() => setScheduleFor(null)} onDone={() => { setScheduleFor(null); invalidate(); }} />
      )}
    </div>
  );
}

function useStaff() {
  return useQuery({
    queryKey: ["staff"],
    queryFn: async () => {
      const [v, roles] = await Promise.all([
        supabase.from("vehicles").select("*").order("display_name"),
        supabase.from("user_roles").select("user_id").eq("role", "driver"),
      ]);
      if (v.error) throw v.error;
      if (roles.error) throw roles.error;
      const ids = (roles.data ?? []).map((r) => r.user_id);
      const p = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] as { id: string; full_name: string }[] };
      return { vehicles: v.data ?? [], drivers: p.data ?? [] };
    },
  });
}

const vehicleStatusLabel: Record<string, string> = { available: "Bo‘sh", assigned: "Biriktirilgan", broken: "Buzilgan" };

function ScheduleDialog({ initial, streets, onClose, onDone }: { initial: string[]; streets: StreetDemandRow[]; onClose: () => void; onDone: () => void }) {
  const staff = useStaff();
  const [selected, setSelected] = useState<string[]>(initial);
  const [vehicle, setVehicle] = useState("");
  const [driver, setDriver] = useState("");
  const start0 = new Date(Date.now() + 2 * 3_600_000); start0.setMinutes(0, 0, 0);
  const [start, setStart] = useState(isoToTashkentLocal(start0.toISOString()));
  const [end, setEnd] = useState(isoToTashkentLocal(new Date(start0.getTime() + 2 * 3_600_000).toISOString()));
  const [key] = useState(() => crypto.randomUUID());
  const startIso = start ? tashkentLocalToIso(start) : "";
  const endIso = end ? tashkentLocalToIso(end) : "";
  const timeError = startIso && endIso && endIso <= startIso ? "Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak" : null;
  const v = staff.data?.vehicles.find((x) => x.id === vehicle);

  const warnings: string[] = [];
  for (const id of selected) {
    const s = streets.find((x) => x.street_id === id);
    if (s && s.unscheduled_households === 0) warnings.push(`${s.name}: hozir ochiq so‘rov yo‘q`);
    if (s && s.next_route_id) warnings.push(`${s.name}: faol jadval mavjud — saqlanmaydi`);
  }
  const unhandledElsewhere = streets.filter((s) => !selected.includes(s.street_id) && s.unscheduled_households > 0 && !s.next_route_id);
  if (unhandledElsewhere.length) warnings.push(`Tanlanmagan ko‘chalarda ochiq so‘rovlar bor: ${unhandledElsewhere.map((s) => s.name).join(", ")}`);
  if (v?.operational_status === "broken") warnings.push("Tanlangan mashina buzilgan");

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("schedule_route", { p_street_ids: selected, p_vehicle: vehicle, p_driver: driver, p_start: startIso, p_end: endIso, p_key: key });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Yo‘nalish saqlandi. Xonadonlar va haydovchiga xabar yuborildi."); onDone(); },
    onError: (e) => toast.error(errorMessage(e), { action: { label: "Qayta urinish", onClick: () => save.mutate() } }),
  });
  const move = (i: number, d: -1 | 1) => setSelected((arr) => { const a = [...arr]; const j = i + d; if (j < 0 || j >= a.length) return a; const left=a[i], right=a[j]; if(left===undefined||right===undefined)return a; a[i]=right; a[j]=left; return a; });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Yo‘nalishni rejalashtirish</DialogTitle>
          <DialogDescription>Ko‘chalar ustuvorlik qoidalari bo‘yicha tartiblangan. Bu optimal marshrut emas — tartibni o‘zgartirishingiz mumkin.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Ko‘chalar</Label>
            <div className="mt-1.5 space-y-1">
              {streets.map((s) => (
                <label key={s.street_id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={selected.includes(s.street_id)} disabled={!!s.next_route_id}
                    onCheckedChange={(c) => setSelected((arr) => c ? [...arr, s.street_id] : arr.filter((x) => x !== s.street_id))} />
                  {s.name} <span className="text-xs text-muted-foreground">({s.demand_households}/{s.active_households})</span>
                </label>
              ))}
            </div>
          </div>
          {selected.length > 0 && (
            <div>
              <Label>To‘xtash tartibi</Label>
              <ol className="mt-1.5 space-y-1">
                {selected.map((id, i) => {
                  const s = streets.find((x) => x.street_id === id);
                  return (
                    <li key={id} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
                      <span className="font-semibold">{i + 1}.</span> <span className="min-w-0 flex-1 truncate">{s?.name}</span>
                      <span className="hidden text-xs text-muted-foreground sm:inline">{s ? recommend(s).reasons[0] ?? "" : ""}</span>
                      <Button variant="ghost" size="icon" aria-label="Yuqoriga" onClick={() => move(i, -1)}><ArrowUp /></Button>
                      <Button variant="ghost" size="icon" aria-label="Pastga" onClick={() => move(i, 1)}><ArrowDown /></Button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Mashina</Label>
              <Select value={vehicle} onValueChange={setVehicle}>
                <SelectTrigger aria-label="Mashina"><SelectValue placeholder="Tanlang" /></SelectTrigger>
                <SelectContent className="z-[1000]">
                  {staff.data?.vehicles.map((x) => (
                    <SelectItem key={x.id} value={x.id} disabled={x.operational_status === "broken"}>{x.display_name} · {vehicleStatusLabel[x.operational_status]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Haydovchi</Label>
              <Select value={driver} onValueChange={setDriver}>
                <SelectTrigger aria-label="Haydovchi"><SelectValue placeholder="Tanlang" /></SelectTrigger>
                <SelectContent className="z-[1000]">
                  {staff.data?.drivers.map((x) => <SelectItem key={x.id} value={x.id}>{x.full_name || "Haydovchi"}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="st">Boshlanish (Toshkent)</Label><Input id="st" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="en">Tugash (Toshkent)</Label><Input id="en" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          {timeError && <p role="alert" className="text-sm text-destructive">{timeError}</p>}
          {warnings.length > 0 && (
            <ul className="space-y-1 rounded-md bg-status-warn-soft p-3 text-sm text-status-warn">
              {warnings.map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}</li>)}
            </ul>
          )}
        </div>
        {save.isError&&<p role="alert" className="text-sm text-destructive">{errorMessage(save.error)}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Bekor qilish</Button>
          <Button disabled={save.isPending || !vehicle || !driver || !selected.length || !!timeError || !start || !end} onClick={() => save.mutate()}>
            {save.isPending && <Loader2 className="animate-spin" />} Tasdiqlash
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoutesPanel({ onChange }: { onChange: () => void }) {
  const staff = useStaff();
  const q = useQuery({
    queryKey: ["disp-routes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("routes").select("*, vehicles(display_name, plate_number), route_streets(stop_order, streets(name))")
        .in("status", ["scheduled", "in_progress", "delayed"]).order("planned_start_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [edit, setEdit] = useState<null | { id: string; vehicle: string; start: string; end: string }>(null);
  const save = useMutation({
    mutationFn: async () => {
      if(!edit) throw new Error("Reys tanlang");
      const { error } = await supabase.rpc("reassign_route", { p_route: edit.id, p_vehicle: edit.vehicle, p_start: tashkentLocalToIso(edit.start), p_end: tashkentLocalToIso(edit.end) });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Yangi jadval tasdiqlandi. Xonadonlarga xabar yuborildi."); setEdit(null); onChange(); staff.refetch(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Section title="Faol yo‘nalishlar">
      {q.isLoading && <Loader2 className="size-5 animate-spin" />}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">Faol yo‘nalish yo‘q</p>}
      <ul className="space-y-3">
        {q.data?.map((r) => (
          <li key={r.id} className={`rounded-lg border p-3 ${r.status === "delayed" ? "border-status-warn/50 bg-status-warn-soft" : ""}`}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{fmtWindow(r.planned_start_at, r.planned_end_at)}</p>
                <p className="text-sm text-muted-foreground"><Truck className="mr-1 inline size-3.5" />{r.vehicles?.display_name} · {[...r.route_streets].sort((a, b) => a.stop_order - b.stop_order).map((s) => s.streets?.name).join(" → ")}</p>
                {r.delay_reason && <p className="mt-1 flex items-center gap-1 text-sm text-status-warn"><AlertOctagon className="size-4" /> {r.delay_reason}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium">{routeStatusLabel[r.status]}</span>
                <Button size="sm" variant={r.status === "delayed" ? "default" : "outline"} onClick={() => setEdit({ id: r.id, vehicle: "", start: isoToTashkentLocal(r.planned_start_at), end: isoToTashkentLocal(r.planned_end_at) })}>
                  <RotateCcw /> Qayta rejalashtirish
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mashina yoki vaqtni o‘zgartirish</DialogTitle>
            <DialogDescription>Avtomatik yetib kelish vaqti taxmin qilinmaydi — yangi oynani o‘zingiz belgilang.</DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="space-y-3">
              <Select value={edit.vehicle} onValueChange={(v) => setEdit({ ...edit, vehicle: v })}>
                <SelectTrigger aria-label="Almashtiruvchi mashina"><SelectValue placeholder="Mashina tanlang" /></SelectTrigger>
                <SelectContent className="z-[1000]">
                  {staff.data?.vehicles.map((x) => <SelectItem key={x.id} value={x.id} disabled={x.operational_status === "broken"}>{x.display_name} · {vehicleStatusLabel[x.operational_status]}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="rs">Boshlanish</Label><Input id="rs" type="datetime-local" value={edit.start} onChange={(e) => setEdit({ ...edit, start: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="re">Tugash</Label><Input id="re" type="datetime-local" value={edit.end} onChange={(e) => setEdit({ ...edit, end: e.target.value })} /></div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button disabled={!edit?.vehicle || save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Tasdiqlash</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function DisputesPanel({ onChange }: { onChange: () => void }) {
  const q = useQuery({
    queryKey: ["disp-disputes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("disputes")
        .select("*, households(house_number), collection_events(driver_outcome, driver_note, driver_recorded_at, household_response)")
        .order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
  const [open, setOpen] = useState<string | null>(null);
  const [followUp, setFollowUp] = useState("");
  const [resolution, setResolution] = useState("");
  const [reopen, setReopen] = useState(true);
  const upd = useMutation({
    mutationFn: async (status: "in_review" | "resolved") => {
      if(!open) throw new Error("E’tiroz tanlang");
      const { error } = await supabase.rpc("update_dispute", { p_dispute: open, p_status: status, p_follow_up: followUp, p_resolution: resolution, p_reopen: reopen });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("E’tiroz yangilandi"); setOpen(null); setFollowUp(""); setResolution(""); onChange(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const d = q.data?.find((x) => x.id === open);
  return (
    <Section title="E’tirozlar">
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">E’tiroz yo‘q</p>}
      <ul className="divide-y">
        {q.data?.map((x) => (
          <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{x.households?.house_number}-uy · <span className={x.status === "resolved" ? "text-status-green" : "text-status-warn"}>{disputeStatusLabel[x.status]}</span></p>
              <p className="truncate text-sm text-muted-foreground">“{x.description}”</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => { setOpen(x.id); setFollowUp(x.follow_up_note ?? ""); }}>Ko‘rish</Button>
          </li>
        ))}
      </ul>
      <Dialog open={!!d} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{d?.households?.house_number}-uy e’tirozi</DialogTitle>
            <DialogDescription>Asl haydovchi va xonadon yozuvlari o‘zgarmaydi.</DialogDescription>
          </DialogHeader>
          {d && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md bg-muted p-3">
                <p><strong>Haydovchi:</strong> {d.collection_events ? outcomeLabel[d.collection_events.driver_outcome] : "—"} · {fmtDateTime(d.collection_events?.driver_recorded_at)}</p>
                {d.collection_events?.driver_note && <p>Izoh: {d.collection_events.driver_note}</p>}
                <p className="mt-1"><strong>Xonadon:</strong> “{d.description}” · {fmtDateTime(d.created_at)}</p>
              </div>
              {d.status === "resolved" ? (
                <p className="text-status-green">Hal qilingan: {d.resolution_note} · {fmtDateTime(d.resolved_at)}</p>
              ) : (
                <>
                  <div className="space-y-1.5"><Label htmlFor="fu">Keyingi qadam (kim, nima qiladi)</Label><Textarea id="fu" value={followUp} onChange={(e) => setFollowUp(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label htmlFor="res">Hal qilish izohi</Label><Textarea id="res" value={resolution} onChange={(e) => setResolution(e.target.value)} /></div>
                  <label className="flex items-center gap-2"><Switch checked={reopen} onCheckedChange={setReopen} /> Qayta olib ketish uchun yangi so‘rov ochish</label>
                </>
              )}
            </div>
          )}
          {d && d.status !== "resolved" && (
            <DialogFooter>
              <Button variant="outline" disabled={upd.isPending} onClick={() => upd.mutate("in_review")}>Ko‘rib chiqishga olish</Button>
              <Button disabled={upd.isPending || resolution.trim().length < 3} onClick={() => upd.mutate("resolved")}>Hal qilindi</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function DemoControls({ onChange }: { onChange: () => void }) {
  const [confirmReset,setConfirmReset]=useState(false);
  const run = useMutation({
    mutationFn: async (fn: "demo_reset" | "demo_signal_house7" | "demo_simulate_72h" | "demo_overdue_case") => {
      const { error } = await supabase.rpc(fn);
      if (error) throw error;
      return fn;
    },
    onSuccess: (fn) => {
      toast.success({ demo_reset: "Demo holati tiklandi", demo_signal_house7: "Simulyatsiya: 7-xonadon signal yubordi", demo_simulate_72h: "Simulyatsiya: 72 soat o‘tdi deb belgilandi", demo_overdue_case: "Simulyatsiya: kutish muddati o‘tgan so‘rov" }[fn]);
      setConfirmReset(false); onChange();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const items = [
    { fn: "demo_reset" as const, label: "Demo holatini tiklash", Icon: RotateCcw },
    { fn: "demo_signal_house7" as const, label: "7-xonadondan signal yuborish", Icon: Trash2 },
    { fn: "demo_simulate_72h" as const, label: "72 soat o‘tishini simulyatsiya qilish", Icon: Timer },
    { fn: "demo_overdue_case" as const, label: "Kutish muddati o‘tgan holatni ko‘rsatish", Icon: AlertTriangle },
  ];
  return (
    <section className="rounded-xl border-2 border-dashed border-status-warn/50 bg-status-warn-soft/50 p-5">
      <h2 className="flex items-center gap-2 font-display font-bold text-status-warn"><FlaskConical className="size-5" /> Demo boshqaruvi (simulyatsiya)</h2>
      <p className="mt-1 text-sm text-muted-foreground">Faqat uchta sintetik demo ko‘chaning yozuvlariga ta’sir qiladi. Tizim soati o‘zgarmaydi. Har bir amal audit tarixiga yoziladi.</p>
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}><DialogContent><DialogHeader><DialogTitle>Demo holatini tiklash?</DialogTitle><DialogDescription>Faqat sintetik demo yozuvlari tiklanadi: A 6/10, B 3/10 va o‘tgan va’da, C 6/10. Haqiqiy ma’lumotlar va audit tarixi saqlanadi.</DialogDescription></DialogHeader>{run.isError&&<p role="alert" className="text-destructive">{errorMessage(run.error)}</p>}<DialogFooter><Button variant="outline" onClick={()=>setConfirmReset(false)}>Bekor qilish</Button><Button disabled={run.isPending} onClick={()=>run.mutate("demo_reset")}>Faqat demo yozuvlarini tiklash</Button></DialogFooter></DialogContent></Dialog>
      {run.isError&&<p role="alert" className="text-destructive">{errorMessage(run.error)}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map(({ fn, label, Icon }) => (
          <Button key={fn} variant="outline" disabled={run.isPending} onClick={() => fn === "demo_reset" ? setConfirmReset(true) : run.mutate(fn)}>
            {run.isPending && run.variables === fn ? <Loader2 className="animate-spin" /> : <Icon />} {label}
          </Button>
        ))}
      </div>
    </section>
  );
}

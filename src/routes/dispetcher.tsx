import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertOctagon, AlertTriangle, ArrowDown, ArrowUp, CalendarPlus, ClipboardList, Clock, FlaskConical, Gavel, List, Loader2,
  Map as MapIcon, Plus, RotateCcw, Route as RouteIcon, Timer, Trash2, Truck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ExecutionPanel } from "@/components/olib/ExecutionPanel";
import { ServiceTickets } from "@/components/olib/ServiceTickets";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { AppShell, Section } from "@/components/olib/AppShell";
import { StatusBadge, deriveStatus, statusLabel, type HouseStatus } from "@/components/olib/StatusBadge";
import { addStreetEligibility, fromEarlierDay, routeNo, routeTimeliness, streetActions, todayRouteBucket } from "@/lib/timeliness";
import { compareHouse } from "@/lib/format";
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
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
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

const KEYS = [["disp-summary"], ["demand"], ["disp-houses"], ["disp-routes"], ["disp-disputes"], ["execution"], ["disp-corrections"]];
const TABS = [["bugun","Bugun"],["xarita","Xarita"],["sorovlar","So‘rovlar"],["reyslar","Reyslar"],["murojaatlar","Murojaatlar"],["hisobotlar","Hisobotlar"],["sozlamalar","Sozlamalar"]] as const;

function useActiveRoutes() {
  return useQuery({
    queryKey: ["disp-routes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("routes").select("*, vehicles(display_name, plate_number, operational_status), route_streets(stop_order, street_id, streets(name))")
        .in("status", ["scheduled", "in_progress", "delayed"]).order("planned_start_at");
      if (error) throw error;
      return data ?? [];
    },
  });
}
type ActiveRoute = NonNullable<ReturnType<typeof useActiveRoutes>["data"]>[number];
const routeTitle = (r: ActiveRoute) => `${routeNo(r.route_number)} · ${[...r.route_streets].sort((a, b) => a.stop_order - b.stop_order).map((s) => s.streets?.name).join(" → ")}`;
/** Driver/vehicle conflicts among unresolved routes: two in progress, or an in-progress route while an earlier one is unstarted. */
function routeConflicts(routes: ActiveRoute[]) {
  const out: Record<string, string> = {};
  for (const r of routes) {
    for (const o of routes) {
      if (o.id === r.id) continue;
      const same = o.driver_id === r.driver_id ? "haydovchi" : o.vehicle_id === r.vehicle_id ? "mashina" : null;
      if (!same) continue;
      if (r.status === "in_progress" && o.status === "in_progress") out[r.id] = `Bir ${same} ikki faol reysda: ${routeNo(o.route_number)}`;
      else if (r.status === "in_progress" && o.status !== "in_progress" && o.planned_start_at < r.planned_start_at) out[o.id] = `Boshlanmagan, ammo shu ${same} keyingi ${routeNo(r.route_number)} reysida — qayta biriktiring yoki qayta rejalashtiring`;
    }
  }
  return out;
}

function Dispatcher() {
  const qc = useQueryClient();
  const search = useSearch({ from: "/dispetcher" });
  const navigate = useNavigate({ from: "/dispetcher" });
  const tab = search.tab ?? "bugun";
  const setTab = (t: string) => navigate({ search: (p) => ({ ...p, tab: t }) });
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
        .select("id, street_id, house_number, resident_count, latitude, longitude, last_household_confirmed_collection_at, waste_requests(id,status, created_at, estimated_amount, assigned_route_id), collection_events(household_response, driver_outcome, driver_recorded_at), disputes(status)")
        .eq("active", true);
      if (error) throw error;
      return data ?? [];
    },
  });
  const routes = useActiveRoutes();
  const tickets = useQuery({ queryKey: ["disp-ticket-count"], queryFn: async () => { const r = await supabase.from("service_tickets").select("id", { count: "exact", head: true }).neq("status", "resolved"); if (r.error) throw r.error; return r.count ?? 0; } });

  const [scheduleFor, setScheduleFor] = useState<string[] | null>(null);
  const [streetFilter,setStreetFilter] = useState("all");
  const [statusFilter,setStatusFilter] = useState("all");
  const [houseSearch,setHouseSearch] = useState("");
  const [detail,setDetail] = useState<string | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [view, setView] = useState<"list" | "map">("map");
  const [execFilter, setExecFilter] = useState("queued");
  const [focusRoute, setFocusRoute] = useState<string | null>(null);
  const [addFor, setAddFor] = useState<{ street: string; route: string | null } | null>(null);

  const assign = useMutation({
    mutationFn: async (route: string) => { const { data, error } = await supabase.rpc("assign_open_requests", { p_route: route }); if (error) throw error; return data as number; },
    onSuccess: (n) => { toast.success(`Server tasdiqladi: ${n} ta so‘rov reysga biriktirildi`); invalidate(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const s = summary.data;
  const allHouseRows = useMemo(() => (houses.data ?? []).map((h) => {
    const active = h.waste_requests.find((w) => ["open", "assigned", "awaiting_confirmation", "disputed"].includes(w.status));
    const latest = [...h.collection_events].sort((a, b) => b.driver_recorded_at.localeCompare(a.driver_recorded_at))[0];
    const status: HouseStatus = deriveStatus({ activeRequestStatus: active?.status ?? null, latestEventResponse: latest?.household_response ?? null, hasOpenDispute: h.disputes.some((d) => d.status !== "resolved") });
    return { ...h, active, latest, status };
  }).sort((a, b) => Number(a.house_number) - Number(b.house_number)), [houses.data]);
  const streetName = (id: string) => demand.data?.find(x => x.street_id === id)?.name ?? "Ko‘cha";
  const shortStreet = (id: string) => streetName(id).replace(/^Namuna\s+/, "");
  const hs = houseSearch.trim().toLowerCase();
  const houseRows = allHouseRows.filter(h=>(streetFilter==='all'||h.street_id===streetFilter)&&(statusFilter==='all'||h.status===statusFilter)&&(!hs||`${streetName(h.street_id)} ${h.house_number}`.toLowerCase().includes(hs))).sort((a,b)=>compareHouse(streetName(a.street_id),a.house_number,streetName(b.street_id),b.house_number));
  const mapHouses: MapHouse[] = houseRows.flatMap(h => {
    if(h.latitude == null || h.longitude == null) return [];
    const d=demand.data?.find(x=>x.street_id===h.street_id);
    return [{id:h.id,label:h.house_number,street:d?.name??'Ko‘cha',shortLabel:`${shortStreet(h.street_id)} · ${h.house_number}-uy`,lat:h.latitude,lng:h.longitude,status:h.status,detail:h.active?`So‘rov: ${daysSince(h.active.created_at)} kun oldin`:'Faol so‘rov yo‘q',amount:h.active?amountLabel[h.active.estimated_amount]??'—':'—',window:d?.next_route_id?fmtWindow(d.next_route_start,d.next_route_end):'Rejalashtirilmagan'}];
  });
  const detailHouse=allHouseRows.find(h=>h.id===detail);
  const conflicts = routeConflicts(routes.data ?? []);
  const lateRoutes = (routes.data ?? []).filter((r) => routeTimeliness(r).needsAttention);

  const attention: { key: string; label: string; count: number; action: string; go: () => void }[] = [
    { key: "late", label: "Kechikkan yoki muddati o‘tgan reyslar", count: lateRoutes.length, action: "Ro‘yxatni ochish", go: () => { setExecFilter("late_routes"); document.getElementById("bajarilish")?.scrollIntoView({ behavior: "smooth" }); } },
    { key: "unassigned", label: "Reysga biriktirilmagan so‘rovlar", count: s?.["unscheduled_requests"] ?? 0, action: "So‘rovlarni ochish", go: () => setTab("sorovlar") },
    { key: "complaints", label: "Ochiq murojaat va e’tirozlar", count: (tickets.data ?? 0), action: "Murojaatlarni ochish", go: () => setTab("murojaatlar") },
    { key: "vehicles", label: "Transport muammolari", count: s?.["broken_vehicles"] ?? 0, action: "Reyslarni ochish", go: () => setTab("reyslar") },
    { key: "conflicts", label: "Haydovchi/mashina to‘qnashuvlari", count: Object.keys(conflicts).length, action: "Reyslarni ochish", go: () => setTab("reyslar") },
    { key: "corrections", label: "Ko‘rib chiqiladigan tuzatishlar", count: s?.["pending_corrections"] ?? 0, action: "Ko‘rib chiqish", go: () => setTab("murojaatlar") },
  ];

  const streetAct = (d: StreetDemandRow, id: string) => {
    const r = (routes.data ?? []).find((x) => x.id === d.next_route_id);
    if (id === "schedule" || id === "schedule_next") setScheduleFor([d.street_id]);
    else if (id === "assign" && r) assign.mutate(r.id);
    else if (r) { setFocusRoute(id === "open" || id === "review" ? null : r.id); setTab("reyslar"); }
  };

  return (
    <div className="space-y-6">
      <GuidedDemo />
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-extrabold">Dispetcher boshqaruvi</h1>
        <p className="text-sm text-muted-foreground">Ma’lumotlar real vaqtda yangilanadi · Asia/Tashkent vaqti</p>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">{TABS.map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}</TabsList>

        <TabsContent value="bugun" forceMount className="space-y-6 data-[state=inactive]:hidden">
          <Section title="Hozir e’tibor kerak">
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {attention.map((a) => (
                <li key={a.key} className={`rounded-lg border p-3 ${a.count > 0 ? "border-status-warn/50 bg-status-warn-soft" : ""}`}>
                  <p className="font-display text-2xl font-extrabold" data-testid={`attention-${a.key}`}>{summary.isLoading || routes.isLoading ? "…" : a.count}</p>
                  <p className="text-sm font-medium">{a.label}</p>
                  {a.count > 0 ? <Button size="sm" variant="outline" className="mt-2" onClick={a.go}>{a.action}</Button> : <p className="mt-2 text-xs text-muted-foreground">Hozircha yo‘q</p>}
                </li>
              ))}
            </ul>
            {summary.isError && <p role="alert" className="mt-2 text-sm text-destructive">{errorMessage(summary.error)}</p>}
          </Section>
          <TodayRoutes routes={routes.data ?? []} loading={routes.isLoading} onOpen={(id) => { setFocusRoute(id); setTab("reyslar"); }} />
          <div id="bajarilish"><ExecutionPanel onSchedule={street=>setScheduleFor([street])} filter={execFilter} onFilter={setExecFilter}/></div>
        </TabsContent>

        <TabsContent value="xarita" forceMount className="data-[state=inactive]:hidden">
          <Section title="Xonadonlar" action={
            <Tabs value={view} onValueChange={(v) => setView(v as "list" | "map")}>
              <TabsList><TabsTrigger value="map"><MapIcon className="size-4" /> Xarita</TabsTrigger><TabsTrigger value="list"><List className="size-4" /> Ro‘yxat</TabsTrigger></TabsList>
            </Tabs>
          }>
            <p className="mb-3 font-semibold text-status-warn">Demo hudud — manzillar va koordinatalar namuna uchun. Xaritadagi guruhlar yo‘l marshruti emas.</p>
            <div className="mb-3 flex flex-wrap gap-2">
              <Input aria-label="Xonadon qidirish" placeholder="Ko‘cha yoki uy raqami" className="sm:w-60" value={houseSearch} onChange={(e) => setHouseSearch(e.target.value)} />
              <Select value={streetFilter} onValueChange={setStreetFilter}><SelectTrigger className="w-full sm:w-60" aria-label="Ko‘cha filtri"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Barcha ko‘chalar</SelectItem>{demand.data?.map(d=><SelectItem key={d.street_id} value={d.street_id}>{d.name}</SelectItem>)}</SelectContent></Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-full sm:w-52" aria-label="Holat filtri"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Barcha holatlar</SelectItem>{(["red", "yellow", "green", "gray", "disputed"] as const).map(st=><SelectItem key={st} value={st}>{statusLabel(st)}</SelectItem>)}</SelectContent></Select>
              <Button variant="outline" onClick={() => { setFitSignal((n) => n + 1); }}>Barchasini ko‘rsatish</Button>
              <Button variant="ghost" onClick={() => { setStreetFilter("all"); setStatusFilter("all"); setHouseSearch(""); }}>Filtrlarni tozalash</Button>
            </div>
            <div className="mb-3 flex flex-wrap gap-2" aria-label="Holat belgilari">
              {(["red", "yellow", "green", "gray", "disputed"] as const).map((st) => <StatusBadge key={st} status={st} />)}
            </div>
            {houses.isError && <p className="text-sm text-destructive">{errorMessage(houses.error)}</p>}
            {view === "map" && tab === "xarita" ? (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <HouseMap houses={mapHouses} onOpen={setDetail} selected={detail} fitSignal={fitSignal} />
                <aside className="rounded-lg border p-3 text-sm" aria-label="Tanlangan xonadon">
                  {detailHouse ? <HouseDetail h={detailHouse} name={streetName(detailHouse.street_id)} /> : <p className="text-muted-foreground">Xaritada yoki ro‘yxatda xonadonni tanlang. Guruhni bosing — xarita yaqinlashadi.</p>}
                  <ul className="mt-3 max-h-64 divide-y overflow-y-auto border-t" aria-label="Xonadonlar ro‘yxati">{houseRows.map((h) => <li key={h.id}><Button variant="link" className={`h-auto px-0 py-1 ${detail===h.id?"font-bold underline":""}`} aria-current={detail===h.id} onClick={() => setDetail(h.id)}>{shortStreet(h.street_id)} · {h.house_number}-uy</Button></li>)}</ul>
                </aside>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Ko‘cha / uy</th><th className="pr-3">Holat</th><th className="pr-3">So‘rov</th><th className="pr-3">Oxirgi haydovchi yozuvi</th><th>Xonadon tasdig‘i</th></tr></thead>
                  <tbody>
                    {houseRows.map((h) => (
                      <tr key={h.id} className="border-b last:border-0" data-testid={`house-${h.house_number}`}>
                        <td className="py-2 pr-3 font-semibold"><Button variant="link" onClick={()=>setDetail(h.id)}>{streetName(h.street_id)}, {h.house_number}-uy</Button></td>
                        <td className="pr-3"><StatusBadge status={h.status} /></td>
                        <td className="pr-3">{h.active ? `${daysSince(h.active.created_at)} kun oldin` : "—"}</td>
                        <td className="pr-3">{h.latest ? `${outcomeLabel[h.latest.driver_outcome]} · ${fmtDateTime(h.latest.driver_recorded_at)}` : "—"}</td>
                        <td>{h.latest ? responseLabel[h.latest.household_response] : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {houseRows.length === 0 && <p className="py-3 text-sm text-muted-foreground">Mos xonadon yo‘q.</p>}
              </div>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="sorovlar" forceMount className="data-[state=inactive]:hidden">
          <div data-demo="demand"><Section title="Ko‘cha talabi va tavsiyalar">
            <p className="mb-3 text-xs text-muted-foreground">15 kun — pilot kutish sozlamasi, qonuniy me’yor emas. Avvalroq berilgan va’da ustuvor.</p>
            {demand.isLoading && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
            {demand.isError && <p className="text-sm text-destructive">{errorMessage(demand.error)}</p>}
            {demand.data?.length === 0 && <p className="text-sm text-muted-foreground">Faol ko‘chalar yo‘q</p>}
            <div className="space-y-3">
              {[...(demand.data ?? [])].sort((a, b) => recommend(a).priority - recommend(b).priority).map((d) => {
                const rec = recommend(d);
                const th = thresholdCount(d.active_households, d.demand_threshold_percent);
                const r = (routes.data ?? []).find((x) => x.id === d.next_route_id);
                const t = r ? routeTimeliness(r) : null;
                const sa = streetActions({ hasRoute: !!d.next_route_id, overdue: !!t?.overdue, vehicleBroken: r?.vehicles?.operational_status === "broken", unassigned: d.next_route_id ? d.unscheduled_households : 0, demand: d.demand_households, everCollected: !!d.last_completed_collection_at });
                return (
                  <div key={d.street_id} className={`rounded-lg border p-4 ${rec.recommended ? "border-primary/50 bg-accent/40" : ""}`}>
                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="min-w-0">
                        <p className="font-semibold">{d.name}</p>
                        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                          <div><dt className="text-xs text-muted-foreground">Talab</dt><dd className="font-display text-xl font-extrabold" data-testid="street-demand">{d.demand_households} / {d.active_households} xonadon</dd></div>
                          <div><dt className="text-xs text-muted-foreground">Chegara</dt><dd>{th} xonadon ({d.demand_threshold_percent}%)</dd></div>
                          <div><dt className="text-xs text-muted-foreground">So‘rovlar soni</dt><dd>{d.request_count} (reysga biriktirilmagan: {d.unscheduled_households})</dd></div>
                          <div><dt className="text-xs text-muted-foreground">Eng eski so‘rov</dt><dd>{d.oldest_open_at ? `${daysSince(d.oldest_open_at)} kun (${fmtDateTime(d.oldest_open_at)})` : "—"}</dd></div>
                          <div><dt className="text-xs text-muted-foreground">Mavjud jadval</dt><dd>{r ? <>{routeNo(r.route_number)} · {fmtWindow(d.next_route_start, d.next_route_end)} · <RouteStatus r={r} /></> : "Yo‘q"}</dd></div>
                          <div><dt className="text-xs text-muted-foreground">Oxirgi yig‘ish</dt><dd>{d.last_completed_collection_at ? fmtDateTime(d.last_completed_collection_at) : "Oldingi yig‘ish vaqti noma’lum"}</dd></div>
                        </dl>
                        {rec.reasons.length > 0 && (
                          <ul className="mt-3 space-y-1">
                            {rec.reasons.map((x) => <li key={x} className="flex items-start gap-1.5 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warn" /> {x}</li>)}
                          </ul>
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-2 lg:max-w-64 lg:items-end">
                        {rec.recommended && !d.next_route_id && <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Yig‘ish tavsiya etiladi</span>}
                        {sa.actions.map((a) => <Button key={a.id} variant={a.id === "open" ? "outline" : "default"} disabled={a.id === "assign" && assign.isPending} onClick={() => streetAct(d, a.id)}>{a.id.startsWith("schedule") ? <CalendarPlus /> : <RouteIcon />} {a.label}</Button>)}
                        {sa.note && <p className="text-xs text-muted-foreground lg:text-right">{sa.note}</p>}
                        {d.next_route_id && d.unscheduled_households > 0 && <p className="text-xs text-status-warn lg:text-right">{d.unscheduled_households} ta yangi so‘rov hali bu reysga biriktirilmagan.</p>}
                        {d.next_route_id && nearbyStreets(d,demand.data??[]).map(n=><div key={n.street_id} className="text-xs text-muted-foreground lg:text-right"><p>{n.name}: yaqin ko‘cha, reysi yo‘q.</p><Button size="sm" variant="outline" className="mt-1" onClick={()=>setAddFor({street:n.street_id,route:d.next_route_id})}><Plus /> Mavjud reysga qo‘shish</Button></div>)}
                        {!d.next_route_id && (routes.data??[]).some(x=>addStreetEligibility({...x,streetIds:x.route_streets.map(rs=>rs.street_id)},d.street_id).ok) && <Button variant="outline" onClick={()=>setAddFor({street:d.street_id,route:null})}><Plus /> Mavjud reysga qo‘shish</Button>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Section></div>
        </TabsContent>

        <TabsContent value="reyslar" forceMount className="data-[state=inactive]:hidden">
          <div id="reyslar" data-demo="routes"><RoutesPanel routes={routes} conflicts={conflicts} focus={focusRoute} onFocused={() => setFocusRoute(null)} onAssign={(id) => assign.mutate(id)} onChange={invalidate} /></div>
        </TabsContent>

        <TabsContent value="murojaatlar" forceMount className="space-y-6 data-[state=inactive]:hidden">
          <ServiceTickets onSchedule={street=>setScheduleFor([street])}/>
          <div className="grid gap-6 xl:grid-cols-2">
            <DisputesPanel onChange={invalidate} />
            <CorrectionsPanel onChange={invalidate} />
          </div>
        </TabsContent>

        <TabsContent value="hisobotlar">
          <Section title="Hisobotlar"><p className="mb-3 text-sm text-muted-foreground">Filtrlangan operatsion hisobotlar va CSV eksport alohida sahifada.</p><Button asChild><Link to="/hisobotlar">Hisobotlarni ochish</Link></Button></Section>
        </TabsContent>

        <TabsContent value="sozlamalar" className="space-y-6">
          <Section title="Sozlamalar"><p className="mb-3 text-sm text-muted-foreground">Ko‘chalar, xonadonlar, transport va CSV import.</p><Button asChild><Link to="/sozlamalar">Sozlamalarni ochish</Link></Button></Section>
          <DemoControls onChange={()=>{invalidate();qc.invalidateQueries();}} />
        </TabsContent>
      </Tabs>

      <Dialog open={!!detailHouse && !(tab === "xarita" && view === "map")} onOpenChange={o=>!o&&setDetail(null)}><DialogContent><DialogHeader><DialogTitle>{detailHouse ? `${streetName(detailHouse.street_id)}, ${detailHouse.house_number}-uy` : ""}</DialogTitle><DialogDescription>Operatsion tafsilotlar · moliyaviy ma’lumot ko‘rsatilmaydi.</DialogDescription></DialogHeader>{detailHouse&&<HouseDetail h={detailHouse} name={streetName(detailHouse.street_id)} />}</DialogContent></Dialog>
      {addFor && demand.data && <AddStreetDialog street={addFor.street} initialRoute={addFor.route} streets={demand.data} routes={routes.data ?? []} onClose={() => setAddFor(null)} onDone={() => { setAddFor(null); invalidate(); }} />}
      {scheduleFor && demand.data && (
        <ScheduleDialog initial={scheduleFor} streets={demand.data} onClose={() => setScheduleFor(null)} onDone={() => { setScheduleFor(null); invalidate(); }} />
      )}
    </div>
  );
}

function HouseDetail({ h, name }: { h: { status: HouseStatus; house_number: string; active?: { estimated_amount: string; created_at: string; assigned_route_id: string | null } | undefined; latest?: { driver_outcome: string; household_response: string } | undefined }; name: string }) {
  return <div className="space-y-2"><p className="font-semibold">{name}, {h.house_number}-uy</p><StatusBadge status={h.status}/><p>So‘rov: {h.active?`${amountLabel[h.active.estimated_amount]} · ${fmtDateTime(h.active.created_at)} · ${h.active.assigned_route_id?'reysga biriktirilgan':'reysga biriktirilmagan'}`:'Faol so‘rov yo‘q'}</p><p>Haydovchi: {h.latest?outcomeLabel[h.latest.driver_outcome]:'Yozuv yo‘q'}</p><p>Xonadon javobi: {h.latest?responseLabel[h.latest.household_response]:'—'}</p></div>;
}

function RouteStatus({ r }: { r: { status: string; planned_start_at: string; planned_end_at: string } }) {
  const t = routeTimeliness(r);
  return <span className="inline-flex flex-wrap items-center gap-1 align-middle"><span className="rounded-full border px-2 py-0.5 text-xs">{routeStatusLabel[r.status]}</span>{t.overdue && <span className="rounded-full border border-status-warn/40 bg-status-warn-soft px-2 py-0.5 text-xs text-status-warn">Vaqti o‘tgan</span>}</span>;
}

function CorrectionsPanel({ onChange }: { onChange: () => void }) {
  const q = useQuery({ queryKey: ["disp-corrections"], queryFn: async () => { const r = await supabase.from("collection_corrections").select("*, collection_events(household_id, households(house_number, streets(name)))").order("created_at", { ascending: false }).limit(20); if (r.error) throw r.error; return r.data ?? []; } });
  const [note, setNote] = useState<Record<string, string>>({});
  const rev = useMutation({ mutationFn: async (v: { id: string; ok: boolean }) => { const { error } = await supabase.rpc("review_correction", { p_correction: v.id, p_approve: v.ok, p_note: note[v.id] ?? "" }); if (error) throw error; }, onSuccess: () => { toast.success("Server tasdiqladi: qaror saqlandi"); q.refetch(); onChange(); }, onError: (e) => toast.error(errorMessage(e)) });
  const st: Record<string, string> = { applied: "Qo‘llangan", pending_review: "Ko‘rib chiqilmoqda", rejected: "Rad etilgan" };
  return <Section title="Haydovchi tuzatishlari">
    <p className="mb-2 text-xs text-muted-foreground">Asl yozuv qiymatlari saqlanadi. Xonadon javob bergan yozuvlar faqat dispetcher qarori bilan tuzatiladi.</p>
    {q.data?.length === 0 && <p className="text-sm text-muted-foreground">Tuzatish yo‘q</p>}
    <ul className="divide-y">{q.data?.map((c) => <li key={c.id} className="py-2 text-sm"><p className="font-semibold">{c.collection_events?.households?.streets?.name}, {c.collection_events?.households?.house_number}-uy · {st[c.status]}</p><p>{outcomeLabel[c.original_outcome]} → {outcomeLabel[c.new_outcome]} · {fmtDateTime(c.created_at)}</p><p className="text-muted-foreground">Sabab: {c.reason}</p>{c.review_note && <p className="text-muted-foreground">Qaror: {c.review_note}</p>}
      {c.status === "pending_review" && <div className="mt-2 space-y-2"><Textarea aria-label="Qaror izohi" value={note[c.id] ?? ""} onChange={(e) => setNote({ ...note, [c.id]: e.target.value })} /><div className="flex gap-2"><Button size="sm" disabled={rev.isPending || (note[c.id] ?? "").trim().length < 3} onClick={() => rev.mutate({ id: c.id, ok: true })}>Tasdiqlash</Button><Button size="sm" variant="outline" disabled={rev.isPending || (note[c.id] ?? "").trim().length < 3} onClick={() => rev.mutate({ id: c.id, ok: false })}>Rad etish</Button></div></div>}</li>)}</ul>
  </Section>;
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

function RoutesPanel({ routes: q, conflicts, focus, onFocused, onAssign, onChange }: { routes: ReturnType<typeof useActiveRoutes>; conflicts: Record<string, string>; focus: string | null; onFocused: () => void; onAssign: (id: string) => void; onChange: () => void }) {
  const staff = useStaff();
  const [edit, setEdit] = useState<null | { id: string; vehicle: string; start: string; end: string }>(null);
  useEffect(() => { if (!focus) return; const r = q.data?.find((x) => x.id === focus); if (r) setEdit({ id: r.id, vehicle: "", start: isoToTashkentLocal(r.planned_start_at), end: isoToTashkentLocal(r.planned_end_at) }); onFocused(); }, [focus, q.data, onFocused]);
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
    <Section title="Yakunlanmagan reyslar">
      {q.isLoading && <Loader2 className="size-5 animate-spin" />}
      {q.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">Faol yo‘nalish yo‘q</p>}
      <ul className="space-y-3">
        {q.data?.map((r) => {
          const t = routeTimeliness(r); const broken = r.vehicles?.operational_status === "broken";
          return (
          <li key={r.id} className={`rounded-lg border p-3 ${t.needsAttention || conflicts[r.id] ? "border-status-warn/50 bg-status-warn-soft" : ""}`}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{routeTitle(r)}</p>
                <p className="text-sm">{fmtWindow(r.planned_start_at, r.planned_end_at)} · <RouteStatus r={r} /></p>
                <p className="text-sm text-muted-foreground"><Truck className="mr-1 inline size-3.5" />{r.vehicles?.display_name}{broken ? " · Buzilgan" : ""}</p>
                {r.delay_reason && <p className="mt-1 flex items-center gap-1 text-sm text-status-warn"><AlertOctagon className="size-4" /> {r.delay_reason}</p>}
                {conflicts[r.id] && <p className="mt-1 flex items-center gap-1 text-sm text-status-warn"><AlertTriangle className="size-4" /> {conflicts[r.id]}</p>}
                <p className="mt-1 text-[11px] text-muted-foreground">ID {r.id}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Button size="sm" variant={t.needsAttention || broken || conflicts[r.id] ? "default" : "outline"} onClick={() => setEdit({ id: r.id, vehicle: "", start: isoToTashkentLocal(r.planned_start_at), end: isoToTashkentLocal(r.planned_end_at) })}>
                  <RotateCcw /> {broken ? "Zaxira transport biriktirish" : "Qayta rejalashtirish"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => onAssign(r.id)}>Yangi so‘rovlarni biriktirish</Button>
              </div>
            </div>
          </li>);
        })}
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

function TodayRoutes({ routes, loading, onOpen }: { routes: ActiveRoute[]; loading: boolean; onOpen: (id: string) => void }) {
  const [f, setF] = useState<"all" | "queued" | "in_progress" | "late">("all");
  const rows = routes.map((r) => ({ r, b: todayRouteBucket(r) })).filter((x) => x.b !== null);
  const count = (b: string) => rows.filter((x) => x.b === b).length;
  const shown = rows.filter((x) => f === "all" || x.b === f);
  const filters = [["all", "Barchasi", rows.length], ["queued", "Navbatda", count("queued")], ["in_progress", "Jarayonda", count("in_progress")], ["late", "Kechikkan", count("late")]] as const;
  return (
    <Section title="Bugungi reyslar">
      <p className="mb-2 text-xs text-muted-foreground">Bugun rejalashtirilgan, boshlangan va yakunlanmagan kechikkan reyslar. Oldingi kunlardan qolgan kechikkan reyslar ham shu yerda ko‘rsatiladi, chunki ular hali bajarilmagan.</p>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Reys filtri">
        {filters.map(([v, l, n]) => <Button key={v} size="sm" variant={f === v ? "default" : "outline"} aria-pressed={f === v} onClick={() => setF(v)}>{l} ({n})</Button>)}
      </div>
      {loading && <p className="text-sm text-muted-foreground">Yuklanmoqda…</p>}
      {!loading && shown.length === 0 && <p className="text-sm text-muted-foreground">Bu filtr bo‘yicha reys yo‘q.</p>}
      <ul className="divide-y" data-testid="today-routes">
        {shown.map(({ r }) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
            <div className="min-w-0">
              <p className="truncate font-semibold">{routeTitle(r)}</p>
              <p className="text-xs text-muted-foreground">{fmtWindow(r.planned_start_at, r.planned_end_at)} · <RouteStatus r={r} />{fromEarlierDay(r) && <span className="ml-1">· oldingi kundan qolgan</span>}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => onOpen(r.id)}>Reysni ochish</Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function AddStreetDialog({ street, initialRoute, streets, routes, onClose, onDone }: { street: string; initialRoute: string | null; streets: StreetDemandRow[]; routes: ActiveRoute[]; onClose: () => void; onDone: () => void }) {
  const staff = useStaff();
  const [streetId, setStreetId] = useState(street);
  const [routeId, setRouteId] = useState<string>(initialRoute ?? "");
  const [position, setPosition] = useState<number | null>(null);
  const [key] = useState(() => crypto.randomUUID());
  const target = streets.find((x) => x.street_id === streetId);
  const options = routes.map((r) => ({ r, e: addStreetEligibility({ ...r, streetIds: r.route_streets.map((rs) => rs.street_id) }, streetId) }));
  const route = options.find((o) => o.r.id === routeId && o.e.ok)?.r ?? null;
  const stops = route ? [...route.route_streets].sort((a, b) => a.stop_order - b.stop_order) : [];
  const pos = position ?? stops.length + 1;
  const driver = route ? staff.data?.drivers.find((d) => d.id === route.driver_id)?.full_name ?? "Haydovchi" : "";
  const otherRoute = target?.next_route_id && target.next_route_id !== routeId;
  const save = useMutation({
    mutationFn: async () => {
      if (!route) throw new Error("Reysni tanlang");
      const { data, error } = await supabase.rpc("add_street_to_route", { p_route: route.id, p_street: streetId, p_position: pos, p_key: key });
      if (error) throw error;
      return data as { linked_requests?: number; repeated?: boolean };
    },
    onSuccess: (d) => { toast.success(d.repeated ? "Bu amal avval saqlangan edi" : `Server tasdiqladi: ko‘cha qo‘shildi, ${d.linked_requests ?? 0} ta so‘rov biriktirildi`); onDone(); },
  });
  const vehicleNote = route ? staff.data?.vehicles.find((v) => v.id === route.vehicle_id)?.capacity_note : null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Mavjud reysga qo‘shish</DialogTitle>
          <DialogDescription>Ko‘chani tugallanmagan rejalashtirilgan reysga qo‘shing. Mavjud xonadonlarning vaqti o‘zgarmaydi.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div><Label>1. Ko‘cha</Label>
            <Select value={streetId} onValueChange={(v) => { setStreetId(v); setPosition(null); }}><SelectTrigger aria-label="Ko‘cha"><SelectValue /></SelectTrigger><SelectContent>{streets.map((x) => <SelectItem key={x.street_id} value={x.street_id}>{x.name}</SelectItem>)}</SelectContent></Select>
            {otherRoute && <p className="mt-1 text-status-warn">Bu ko‘cha allaqachon boshqa tugallanmagan reysda — qo‘shib bo‘lmaydi.</p>}
          </div>
          <div><Label>2. Reys</Label>
            <ul className="mt-1 space-y-1" role="radiogroup" aria-label="Reys">
              {options.length === 0 && <li className="text-muted-foreground">Tugallanmagan reys yo‘q.</li>}
              {options.map(({ r, e }) => (
                <li key={r.id}>
                  <button type="button" role="radio" aria-checked={routeId === r.id} disabled={!e.ok} onClick={() => { setRouteId(r.id); setPosition(null); }} className={`w-full rounded-md border p-2 text-left disabled:opacity-60 ${routeId === r.id && e.ok ? "border-primary bg-accent" : ""}`}>
                    <span className="block font-medium">{routeTitle(r)}</span>
                    <span className="block text-xs text-muted-foreground">{fmtWindow(r.planned_start_at, r.planned_end_at)} · {r.vehicles?.display_name}</span>
                    {!e.ok && <span className="block text-xs text-status-warn">{e.reason}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {route && target && <>
            <div className="rounded-md bg-muted p-2">
              <p><strong>Haydovchi:</strong> {driver} · <strong>Mashina:</strong> {route.vehicles?.display_name} ({route.vehicles?.plate_number})</p>
              <p><strong>Qo‘shiladi:</strong> {target.active_households} xonadon, {target.unscheduled_households} ta ochiq so‘rov</p>
              <p><strong>Sig‘im:</strong> {vehicleNote || "Noma’lum — sig‘im ma’lumoti kiritilmagan"} · <strong>Davomiylik:</strong> noma’lum</p>
              {target.active_households > 15 && <p className="text-status-warn">Ko‘p xonadon qo‘shilmoqda — vaqt oynasi yetishini tekshiring.</p>}
            </div>
            <div><Label>3. To‘xtash tartibi</Label>
              <Select value={String(pos)} onValueChange={(v) => setPosition(Number(v))}><SelectTrigger aria-label="To‘xtash tartibi"><SelectValue /></SelectTrigger>
                <SelectContent>{Array.from({ length: stops.length + 1 }, (_, i) => i + 1).map((i) => <SelectItem key={i} value={String(i)}>{i === stops.length + 1 ? `${i}. Oxirida` : `${i}. ${stops[i - 1]?.streets?.name ?? ""} dan oldin`}</SelectItem>)}</SelectContent></Select>
              <p className="mt-1 text-xs text-muted-foreground">Yangi tartib: {[...stops.slice(0, pos - 1).map((x) => x.streets?.name), target.name, ...stops.slice(pos - 1).map((x) => x.streets?.name)].join(" → ")}</p>
            </div>
            <p className="text-xs text-muted-foreground">Yangi xonadonlarga tasdiqlangan vaqt, haydovchiga yangilangan ro‘yxat yuboriladi.</p>
          </>}
          {save.isError && <p role="alert" className="text-destructive">{errorMessage(save.error)}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Bekor qilish</Button>
          <Button disabled={!route || !!otherRoute || save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />} Tasdiqlash</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

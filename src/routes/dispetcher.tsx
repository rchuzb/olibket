import { createFileRoute, Link, redirect, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertOctagon, AlertTriangle, ArrowDown, ArrowUp, CalendarPlus, ClipboardList, Clock, FlaskConical, Gavel, List, Loader2,
  Info, Map as MapIcon, Plus, RotateCcw, Route as RouteIcon, Timer, Trash2, Truck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ExecutionPanel } from "@/components/olib/ExecutionPanel";
import { CaseInbox, useCases } from "@/components/olib/CaseInbox";
import { openComplaintCount } from "@/lib/cases";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { GuidedDemo } from "@/components/olib/GuidedDemo";
import { AppShell, Section } from "@/components/olib/AppShell";
import { StatusBadge, deriveStatus, statusLabel, type HouseStatus } from "@/components/olib/StatusBadge";
import { addStreetEligibility, fromEarlierDay, routeNo, routeTimeliness, streetActions, tashkentDayBounds, todayRouteBucket, todaySummary, type TodayBucket } from "@/lib/timeliness";
import { compareHouse, fmtAgo } from "@/lib/format";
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
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { tab?: string } => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  beforeLoad: ({ search }) => {
    // Old deep links: reports and settings open their real screens directly.
    if (search.tab === "hisobotlar") throw redirect({ to: "/hisobotlar" });
    if (search.tab === "sozlamalar") throw redirect({ to: "/sozlamalar" });
  },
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

const KEYS = [["disp-summary"], ["demand"], ["disp-houses"], ["disp-routes"], ["disp-today-routes"], ["execution"], ["disp-cases"]];
const ROUTE_SELECT = "*, vehicles(display_name, plate_number, operational_status), route_streets(stop_order, street_id, streets(name))";

function useActiveRoutes() {
  return useQuery({
    queryKey: ["disp-routes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("routes").select(ROUTE_SELECT)
        .in("status", ["scheduled", "in_progress", "delayed"]).order("planned_start_at");
      if (error) throw error;
      return data ?? [];
    },
  });
}
/** Every route planned for today (Asia/Tashkent), any status — needed for "bajarildi" counts. */
function useTodayRoutes() {
  return useQuery({
    queryKey: ["disp-today-routes"],
    queryFn: async () => {
      const b = tashkentDayBounds();
      const { data, error } = await supabase.from("routes").select(ROUTE_SELECT).gte("planned_start_at", b.from).lte("planned_start_at", b.to).order("planned_start_at");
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
      const expiration = await supabase.rpc("expire_confirmations");
      if (expiration.error) throw expiration.error;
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
  const todayRoutes = useTodayRoutes();
  const cases = useCases();

  const [scheduleFor, setScheduleFor] = useState<string[] | null>(null);
  const [streetFilter,setStreetFilter] = useState("all");
  const [statusFilter,setStatusFilter] = useState("all");
  const [houseSearch,setHouseSearch] = useState("");
  const [detail,setDetail] = useState<string | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [view, setView] = useState<"list" | "map">("map");
  const [execFilter, setExecFilter] = useState("");
  const [statsOpen, setStatsOpen] = useState(false);
  const [routeFilter, setRouteFilter] = useState<"all" | TodayBucket>("all");
  const [allStreets, setAllStreets] = useState(false);
  const [streetDetail, setStreetDetail] = useState<string | null>(null);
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

  const streetAct = (d: StreetDemandRow, id: string) => {
    const r = (routes.data ?? []).find((x) => x.id === d.next_route_id) ?? (routes.data ?? []).find((x) => x.route_streets.some((rs) => rs.street_id === d.street_id));
    if (id === "schedule" || id === "schedule_next") setScheduleFor([d.street_id]);
    else if (id === "assign" && r) assign.mutate(r.id);
    else if (r) { setFocusRoute(id === "open" || id === "review" ? null : r.id); setTab("reyslar"); }
  };
  const allTodayRoutes = useMemo(() => { const m = new Map<string, ActiveRoute>(); for (const r of [...(todayRoutes.data ?? []), ...(routes.data ?? [])]) m.set(r.id, r); return [...m.values()].sort((a, b) => a.planned_start_at.localeCompare(b.planned_start_at)); }, [todayRoutes.data, routes.data]);
  const tsum = todaySummary(allTodayRoutes);
  const caseList = cases.data?.cases ?? [];
  const homeLoading = summary.isLoading || routes.isLoading || todayRoutes.isLoading || cases.isLoading || demand.isLoading;
  const homeError = summary.error ?? routes.error ?? todayRoutes.error ?? cases.error ?? demand.error;
  const retryHome = () => { summary.refetch(); routes.refetch(); todayRoutes.refetch(); cases.refetch(); demand.refetch(); };
  const goRoutes = (f: "all" | TodayBucket) => { setRouteFilter(f); document.getElementById("bugungi-reyslar")?.scrollIntoView({ behavior: "smooth" }); };
  const cards: { key: string; label: string; value: string; sub?: string; def: string; go: () => void }[] = [
    { key: "requests", label: "Yangi so‘rovlar", value: String(s?.["unscheduled_requests"] ?? 0), def: "Faol, hali tegishli reysga biriktirilmagan so‘rovlar.", go: () => setTab("sorovlar") },
    { key: "today", label: "Bugungi reyslar", value: `${tsum.done} / ${tsum.total}`, sub: `bajarildi${tsum.carried ? ` · +${tsum.carried} oldingi kundan` : ""}`, def: "Bugun (Toshkent) rejalashtirilgan reyslar: yakunlangan / jami. Oldingi kunlardan qolgan yakunlanmagan reyslar alohida sanaladi.", go: () => goRoutes("all") },
    { key: "late", label: "Kechikkanlar", value: String(lateRoutes.length), def: "Kechikish qayd etilgan yoki va’da muddati o‘tgan yakunlanmagan reyslar. Har bir reys bir marta sanaladi.", go: () => goRoutes("late") },
    { key: "cases", label: "Murojaatlar", value: String(openComplaintCount(caseList)), def: "Hal qilinmagan xizmat muammolari va e’tirozlar. Murojaatga bog‘langan e’tiroz bir marta sanaladi.", go: () => setTab("murojaatlar") },
  ];

  const streetsOf = (r: ActiveRoute) => [...r.route_streets].sort((a, b) => a.stop_order - b.stop_order).map((x) => x.streets?.name ?? "").join(", ");
  const openRoute = (id: string) => { setFocusRoute(id); setTab("reyslar"); };
  type Todo = { key: string; problem: string; where: string; when: string; action: string; go: () => void };
  const todos: Todo[] = [];
  for (const r of lateRoutes) todos.push({ key: `late-${r.id}`, problem: `${streetsOf(r)} reysi kechikdi.`, where: routeNo(r.route_number), when: Date.parse(r.planned_end_at) < Date.now() ? `Va’da qilingan vaqt ${fmtAgo(r.planned_end_at)} tugagan.` : `Kechikish qayd etilgan${r.delay_reason ? `: ${r.delay_reason}` : ""}.`, action: "Ko‘rib chiqish", go: () => openRoute(r.id) });
  for (const r of routes.data ?? []) if (r.vehicles?.operational_status === "broken") todos.push({ key: `veh-${r.id}`, problem: `${r.vehicles.display_name} buzilgan.`, where: `${routeNo(r.route_number)} · ${streetsOf(r)}`, when: fmtWindow(r.planned_start_at, r.planned_end_at), action: "Zaxira transport", go: () => openRoute(r.id) });
  for (const [id, msg] of Object.entries(conflicts)) { const r = routes.data?.find((x) => x.id === id); if (r) todos.push({ key: `conf-${id}`, problem: "Haydovchi yoki mashina to‘qnashuvi.", where: `${routeNo(r.route_number)} · ${msg}`, when: fmtWindow(r.planned_start_at, r.planned_end_at), action: "Qayta rejalash", go: () => openRoute(r.id) }); }
  for (const d of demand.data ?? []) {
    if (d.unscheduled_households === 0) continue;
    const rr = (routes.data ?? []).find((x) => x.id === d.next_route_id);
    if (!rr && !recommend(d).recommended) continue;
    todos.push({ key: `req-${d.street_id}`, problem: `${d.name}: ${d.unscheduled_households} ta yangi so‘rov reysga biriktirilmagan.`, where: rr ? `Mavjud reys: ${routeNo(rr.route_number)}` : "Reys belgilanmagan", when: d.oldest_open_at ? `Eng eski so‘rov ${fmtAgo(d.oldest_open_at)}` : "", action: rr ? "Biriktirish" : "Rejalash", go: () => (rr ? assign.mutate(rr.id) : setScheduleFor([d.street_id])) });
  }
  const newComplaints = caseList.filter((c) => c.type !== "correction" && c.status === "new");
  const oldestC = newComplaints[newComplaints.length - 1];
  if (oldestC) todos.push({ key: "cases", problem: `${newComplaints.length} ta yangi murojaat javob kutmoqda.`, where: "Xonadon murojaatlari va e’tirozlar", when: `Eng eskisi ${fmtAgo(oldestC.created_at)}`, action: "Ko‘rib chiqish", go: () => setTab("murojaatlar") });
  const pendingCorr = caseList.filter((c) => c.type === "correction" && c.status === "new");
  const oldestK = pendingCorr[pendingCorr.length - 1];
  if (oldestK) todos.push({ key: "corrections", problem: `${pendingCorr.length} ta haydovchi tuzatishi qaror kutmoqda.`, where: "Xonadon javob bergan yozuvlar", when: `Eng eskisi ${fmtAgo(oldestK.created_at)}`, action: "Ko‘rib chiqish", go: () => setTab("murojaatlar") });

  const streetInfo = (d: StreetDemandRow) => {
    const rec = recommend(d);
    const r = (routes.data ?? []).find((x) => x.id === d.next_route_id) ?? (routes.data ?? []).find((x) => x.route_streets.some((rs) => rs.street_id === d.street_id));
    const t = r ? routeTimeliness(r) : null;
    const sa = streetActions({ hasRoute: !!r, overdue: !!t?.overdue, vehicleBroken: r?.vehicles?.operational_status === "broken", unassigned: r ? d.unscheduled_households : 0, demand: d.demand_households, everCollected: !!d.last_completed_collection_at });
    const state = r ? (t?.overdue ? "Kechikkan" : r.status === "delayed" ? "Kechikmoqda" : r.status === "in_progress" ? "Jarayonda" : "Rejalashtirilgan") : rec.recommended ? "Rejalash kerak" : d.demand_households > 0 ? "Kutilmoqda" : "So‘rov yo‘q";
    const warn = state === "Kechikkan" || state === "Kechikmoqda" || state === "Rejalash kerak";
    return { rec, r, t, sa, state, warn, actionable: d.demand_households > 0 || d.unscheduled_households > 0 || !!r };
  };
  const streetRows = [...(demand.data ?? [])].sort((a, b) => recommend(a).priority - recommend(b).priority).map((d) => ({ d, ...streetInfo(d) }));
  const shownStreets = streetRows.filter((x) => allStreets || x.actionable);
  const sd = streetRows.find((x) => x.d.street_id === streetDetail);
  const actBtn = (x: (typeof streetRows)[number], size: "sm" | "default" = "sm") => { const a = x.sa.actions[0]; return a ? <Button size={size} variant={a.id === "open" ? "outline" : "default"} disabled={a.id === "assign" && assign.isPending} onClick={() => streetAct(x.d, a.id)}>{a.label}</Button> : null; };

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-extrabold">Dispetcher boshqaruvi</h1>
        <p className="text-sm text-muted-foreground">Real vaqtda · Asia/Tashkent</p>
        <Button asChild variant="outline" className="mt-3"><Link to="/ai-dispetcher" search={{ view: "planner" }}>AI dispetcher — sig‘imga mos reyslar</Link></Button>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsContent value="bugun" forceMount className="space-y-6 data-[state=inactive]:hidden">
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Qisqa ko‘rsatkichlar">
            {cards.map((c) => (
              <li key={c.key} className="relative rounded-xl border bg-card shadow-[var(--shadow-card)]">
                <button type="button" onClick={c.go} className="block w-full rounded-xl p-4 pr-10 text-left hover:bg-muted/50" aria-label={`${c.label}: ${c.value}`}>
                  <span className="block text-sm font-medium text-muted-foreground">{c.label}</span>
                  <span className="mt-1 block font-display text-3xl font-extrabold" data-testid={`card-${c.key}`}>{homeLoading ? "…" : homeError ? "—" : c.value}</span>
                  {c.sub && !homeLoading && !homeError && <span className="block text-xs text-muted-foreground">{c.sub}</span>}
                </button>
                <Popover><PopoverTrigger asChild><Button size="icon" variant="ghost" className="absolute top-2 right-2 size-7" aria-label={`${c.label} — ta’rif`}><Info className="size-4" /></Button></PopoverTrigger><PopoverContent className="z-[600] w-64 text-sm">{c.def}</PopoverContent></Popover>
              </li>
            ))}
          </ul>

          <Section title="Hozir bajarish kerak">
            {homeError ? (
              <div role="alert" className="text-sm text-destructive"><p>Ma’lumotlarni yuklab bo‘lmadi — holat noma’lum.</p><p className="text-xs">{errorMessage(homeError)}</p><Button size="sm" className="mt-2" onClick={retryHome}>Qayta urinish</Button></div>
            ) : homeLoading ? <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Yuklanmoqda" />
            : todos.length === 0 ? <p className="text-sm text-status-green" data-testid="all-clear">Barcha ishlar joyida. Hozir shoshilinch vazifa yo‘q.</p>
            : <ul className="divide-y" data-testid="todo-list">{todos.map((t) => (
                <li key={t.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <div className="min-w-0"><p className="font-semibold">{t.problem}</p><p className="text-sm text-muted-foreground">{t.where}{t.when ? ` · ${t.when}` : ""}</p></div>
                  <Button size="sm" onClick={t.go}>{t.action}</Button>
                </li>))}</ul>}
          </Section>

          <div id="bugungi-reyslar"><TodayRoutes routes={allTodayRoutes} loading={routes.isLoading || todayRoutes.isLoading} filter={routeFilter} onFilter={setRouteFilter} onOpen={openRoute} /></div>

          <Collapsible open={statsOpen} onOpenChange={setStatsOpen}>
            <CollapsibleTrigger asChild><Button variant="outline">{statsOpen ? "Batafsil statistikani yopish" : "Batafsil statistika"}</Button></CollapsibleTrigger>
            <CollapsibleContent><div id="bajarilish" className="mt-3"><ExecutionPanel onSchedule={(street) => setScheduleFor([street])} filter={execFilter} onFilter={setExecFilter} /></div></CollapsibleContent>
          </Collapsible>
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
          <div data-demo="demand"><Section title="So‘rovlar" action={<Button size="sm" variant="outline" aria-pressed={allStreets} onClick={() => setAllStreets(!allStreets)}>{allStreets ? "Faqat ish bor ko‘chalar" : "Barcha ko‘chalar"}</Button>}>
            {demand.isLoading && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
            {demand.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(demand.error)}</p>}
            {demand.isSuccess && shownStreets.length === 0 && <p className="text-sm text-muted-foreground">{allStreets ? "Faol ko‘chalar yo‘q." : "Hozir ish talab qiladigan ko‘cha yo‘q."}</p>}
            {shownStreets.length > 0 && <>
              <table className="hidden w-full text-sm sm:table" data-testid="street-table">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Ko‘cha</th><th className="pr-3">Chiqindi bor</th><th className="pr-3">Kelish vaqti</th><th className="pr-3">Holat</th><th>Amal</th></tr></thead>
                <tbody>{shownStreets.map((x) => (
                  <tr key={x.d.street_id} className="border-b last:border-0">
                    <td className="py-2 pr-3"><Button variant="link" className="h-auto px-0 font-semibold" onClick={() => setStreetDetail(x.d.street_id)}>{x.d.name}</Button></td>
                    <td className="pr-3" data-testid="street-demand">{x.d.demand_households}/{x.d.active_households} uy</td>
                    <td className="pr-3">{x.r ? fmtWindow(x.r.planned_start_at, x.r.planned_end_at) : "Belgilanmagan"}{x.r && x.d.unscheduled_households > 0 && <span className="block text-xs text-status-warn">{x.d.unscheduled_households} ta biriktirilmagan</span>}</td>
                    <td className="pr-3"><span className={`rounded-full border px-2 py-0.5 text-xs ${x.warn ? "border-status-warn/40 bg-status-warn-soft text-status-warn" : ""}`}>{x.state}</span></td>
                    <td className="py-2"><div className="flex flex-wrap gap-1">{actBtn(x)}<Button size="sm" variant="ghost" onClick={() => setStreetDetail(x.d.street_id)}>Batafsil</Button></div></td>
                  </tr>))}</tbody>
              </table>
              <ul className="space-y-2 sm:hidden">{shownStreets.map((x) => (
                <li key={x.d.street_id} className="rounded-lg border p-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"><p className="min-w-0 truncate font-semibold">{x.d.name}</p><span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${x.warn ? "border-status-warn/40 bg-status-warn-soft text-status-warn" : ""}`}>{x.state}</span></div>
                  <p className="text-sm">{x.d.demand_households}/{x.d.active_households} uy · {x.r ? fmtWindow(x.r.planned_start_at, x.r.planned_end_at) : "Belgilanmagan"}</p>
                  <div className="mt-2 flex flex-wrap gap-2">{actBtn(x)}<Button size="sm" variant="outline" onClick={() => setStreetDetail(x.d.street_id)}>Batafsil</Button></div>
                </li>))}</ul>
            </>}
          </Section></div>
        </TabsContent>

        <TabsContent value="reyslar" forceMount className="data-[state=inactive]:hidden">
          <div id="reyslar" data-demo="routes"><RoutesPanel routes={routes} conflicts={conflicts} focus={focusRoute} onFocused={() => setFocusRoute(null)} onAssign={(id) => assign.mutate(id)} onChange={invalidate} /></div>
        </TabsContent>

        <TabsContent value="murojaatlar" forceMount className="data-[state=inactive]:hidden">
          <CaseInbox onSchedule={(street) => setScheduleFor([street])} />
        </TabsContent>

        <TabsContent value="namoyish" className="space-y-6">
          <GuidedDemo />
          <p className="text-sm"><Link to="/yoriqnoma" className="text-primary underline">Namoyish yo‘riqnomasi</Link></p>
          <DemoControls onChange={() => { invalidate(); qc.invalidateQueries(); }} />
        </TabsContent>
      </Tabs>

      <Sheet open={!!sd} onOpenChange={(o) => !o && setStreetDetail(null)}>
        <SheetContent className="z-[700] w-full overflow-y-auto sm:max-w-md">
          {sd && <>
            <SheetHeader><SheetTitle>{sd.d.name}</SheetTitle><SheetDescription>{sd.state}</SheetDescription></SheetHeader>
            <div className="mt-4 space-y-4 px-4 pb-6 text-sm">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                <div><dt className="text-xs text-muted-foreground">Chiqindi bor</dt><dd className="font-semibold">{sd.d.demand_households}/{sd.d.active_households} uy</dd></div>
                <div><dt className="text-xs text-muted-foreground">Chegara</dt><dd>{thresholdCount(sd.d.active_households, sd.d.demand_threshold_percent)} uy ({sd.d.demand_threshold_percent}%)</dd></div>
                <div><dt className="text-xs text-muted-foreground">Biriktirilmagan</dt><dd>{sd.d.unscheduled_households} ta</dd></div>
                <div><dt className="text-xs text-muted-foreground">Eng eski so‘rov</dt><dd>{sd.d.oldest_open_at ? `${daysSince(sd.d.oldest_open_at)} kun · ${fmtDateTime(sd.d.oldest_open_at)}` : "—"}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-muted-foreground">Reys</dt><dd>{sd.r ? <>{routeNo(sd.r.route_number)} · {fmtWindow(sd.r.planned_start_at, sd.r.planned_end_at)} · <RouteStatus r={sd.r} /></> : "Belgilanmagan"}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-muted-foreground">Oxirgi yig‘ish</dt><dd>{sd.d.last_completed_collection_at ? fmtDateTime(sd.d.last_completed_collection_at) : "Noma’lum"}</dd></div>
              </dl>
              {sd.rec.reasons.length > 0 && <ul className="space-y-1">{sd.rec.reasons.map((x) => <li key={x} className="flex items-start gap-1.5"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warn" /> {x}</li>)}</ul>}
              <div className="flex flex-wrap gap-2">
                {sd.sa.actions.map((a) => <Button key={a.id} size="sm" variant={a.id === "open" ? "outline" : "default"} disabled={a.id === "assign" && assign.isPending} onClick={() => { setStreetDetail(null); streetAct(sd.d, a.id); }}>{a.id.startsWith("schedule") ? <CalendarPlus /> : <RouteIcon />} {a.label}</Button>)}
                {!sd.r && (routes.data ?? []).some((x) => addStreetEligibility({ ...x, streetIds: x.route_streets.map((rs) => rs.street_id) }, sd.d.street_id).ok) && <Button size="sm" variant="outline" onClick={() => { setStreetDetail(null); setAddFor({ street: sd.d.street_id, route: null }); }}><Plus /> Reysga qo‘shish</Button>}
              </div>
              {sd.sa.note && <p className="text-xs text-muted-foreground">{sd.sa.note}</p>}
              {sd.r && nearbyStreets(sd.d, demand.data ?? []).map((n) => <div key={n.street_id} className="rounded-md border p-2 text-xs"><p>{n.name}: yaqin ko‘cha, reysi yo‘q.</p><Button size="sm" variant="outline" className="mt-1" onClick={() => { setStreetDetail(null); setAddFor({ street: n.street_id, route: sd.r?.id ?? null }); }}><Plus /> Reysga qo‘shish</Button></div>)}
              <div>
                <p className="mb-1 font-semibold">Xonadonlar</p>
                <ul className="divide-y rounded-md border">{allHouseRows.filter((h) => h.street_id === sd.d.street_id).sort((a, b) => compareHouse("", a.house_number, "", b.house_number)).map((h) => (
                  <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-1.5"><span className="min-w-0 truncate">{h.house_number}-uy{h.latest ? ` · ${outcomeLabel[h.latest.driver_outcome]} ${fmtDateTime(h.latest.driver_recorded_at)}` : ""}</span><StatusBadge status={h.status} /></li>))}</ul>
              </div>
            </div>
          </>}
        </SheetContent>
      </Sheet>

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

function TodayRoutes({ routes, loading, filter: f, onFilter: setF, onOpen }: { routes: ActiveRoute[]; loading: boolean; filter: "all" | TodayBucket; onFilter: (f: "all" | TodayBucket) => void; onOpen: (id: string) => void }) {
  const staff = useStaff();
  const rows = routes.map((r) => ({ r, b: todayRouteBucket(r) })).filter((x) => x.b !== null);
  const count = (b: string) => rows.filter((x) => x.b === b).length;
  const shown = rows.filter((x) => f === "all" || x.b === f);
  const filters = [["all", "Barchasi", rows.length], ["queued", "Navbatda", count("queued")], ["in_progress", "Jarayonda", count("in_progress")], ["completed", "Bajarilgan", count("completed")], ["late", "Kechikkan", count("late")]] as const;
  const driverName = (id: string) => staff.data?.drivers.find((d) => d.id === id)?.full_name || "Haydovchi";
  return (
    <Section title="Bugungi reyslar">
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Reys filtri">
        {filters.map(([v, l, n]) => <Button key={v} size="sm" variant={f === v ? "default" : "outline"} aria-pressed={f === v} onClick={() => setF(v)}>{l} ({n})</Button>)}
      </div>
      {loading && <p className="text-sm text-muted-foreground">Yuklanmoqda…</p>}
      {!loading && shown.length === 0 && <p className="text-sm text-muted-foreground">Bu filtr bo‘yicha reys yo‘q.</p>}
      <ul className="divide-y" data-testid="today-routes">
        {shown.map(({ r }) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
            <div className="min-w-0">
              <p className="font-semibold">{fmtWindow(r.planned_start_at, r.planned_end_at)} · <span className="font-normal">{[...r.route_streets].sort((a, b) => a.stop_order - b.stop_order).map((s) => s.streets?.name).join(" → ")}</span></p>
              <p className="text-xs text-muted-foreground">{routeNo(r.route_number)} · {driverName(r.driver_id)} · {r.vehicles?.display_name} <RouteStatus r={r} />{fromEarlierDay(r) && <span className="ml-1 rounded-full border px-2 py-0.5">oldingi kundan · {fmtDateTime(r.planned_start_at).slice(0, 10)}</span>}</p>
            </div>
            {UNRESOLVED_ST.includes(r.status) && <Button size="sm" variant="outline" onClick={() => onOpen(r.id)}>Ochish</Button>}
          </li>
        ))}
      </ul>
    </Section>
  );
}
const UNRESOLVED_ST = ["scheduled", "in_progress", "delayed"];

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

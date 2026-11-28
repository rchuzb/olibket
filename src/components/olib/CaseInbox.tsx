import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Section } from "./AppShell";
import { useRealtimeInvalidate } from "./realtime";
import { ticketCategories, ticketStatuses } from "./ServiceTickets";
import { buildCases, type CaseItem, type CaseStatus, type CaseType } from "@/lib/cases";
import { errorMessage, fmtAgo, fmtDateTime, fmtWindow, outcomeLabel, disputeStatusLabel } from "@/lib/format";

const statusText: Record<CaseStatus, string> = { new: "Yangi", in_review: "Ko‘rib chiqilmoqda", resolved: "Hal qilingan" };
const typeText: Record<CaseType, string> = { ticket: "Xizmat muammosi", dispute: "Xonadon e’tirozi", correction: "Haydovchi tuzatishi" };
const corrStatus: Record<string, string> = { applied: "Qo‘llangan", pending_review: "Ko‘rib chiqilmoqda", rejected: "Rad etilgan" };
export const CASE_KEY = ["disp-cases"];

export function useCases() {
  useRealtimeInvalidate(["service_tickets", "disputes"], [CASE_KEY], true);
  return useQuery({
    queryKey: CASE_KEY,
    queryFn: async () => {
      const [t, d, c] = await Promise.all([
        supabase.from("service_tickets").select("*, households(house_number, street_id, streets(name))").order("created_at", { ascending: false }),
        supabase.from("disputes").select("*, households(house_number, streets(name)), collection_events(driver_outcome, driver_note, driver_recorded_at, household_response)").order("created_at", { ascending: false }),
        supabase.from("collection_corrections").select("*, collection_events(household_id, route_id, households(house_number, streets(name)))").order("created_at", { ascending: false }),
      ]);
      if (t.error) throw t.error; if (d.error) throw d.error; if (c.error) throw c.error;
      const tickets = t.data ?? [], disputes = d.data ?? [], corrections = c.data ?? [];
      return { tickets, disputes, corrections, cases: buildCases(tickets, disputes, corrections) };
    },
  });
}

export function CaseInbox({ onSchedule }: { onSchedule: (street: string) => void }) {
  const qc = useQueryClient();
  const q = useCases();
  const [status, setStatus] = useState<CaseStatus>("new");
  const [type, setType] = useState<"all" | CaseType>("all");
  const [open, setOpen] = useState<CaseItem | null>(null);
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [followup, setFollowup] = useState("none"); const [reopen, setReopen] = useState(true);
  const routes = useQuery({ queryKey: ["case-routes"], queryFn: async () => { const r = await supabase.from("routes").select("id, planned_start_at, planned_end_at, status, route_streets(street_id)").in("status", ["scheduled", "in_progress"]); if (r.error) throw r.error; return r.data ?? []; } });
  const done = () => { toast.success("Server tasdiqladi: saqlandi"); setOpen(null); qc.invalidateQueries(); };
  const run = useMutation({
    mutationFn: async (v: { kind: CaseType; status: string; approve?: boolean }) => {
      if (!open) throw new Error("Murojaat tanlang");
      const r = v.kind === "ticket" || (v.kind === "dispute" && open.key.startsWith("t-"))
        ? await supabase.rpc("update_service_ticket", { p_ticket: open.id, p_status: v.status, p_update: a, p_resolution: b, p_followup: (followup === "none" ? null : followup) as unknown as string })
        : v.kind === "dispute" ? await supabase.rpc("update_dispute", { p_dispute: open.id, p_status: v.status as "in_review" | "resolved", p_follow_up: a, p_resolution: b, p_reopen: reopen })
        : await supabase.rpc("review_correction", { p_correction: open.id, p_approve: !!v.approve, p_note: a });
      if (r.error) throw r.error;
    },
    onSuccess: done,
  });

  const data = q.data;
  const tk = (id: string) => data?.tickets.find((x) => x.id === id);
  const dp = (id: string) => data?.disputes.find((x) => x.id === id);
  const cr = (id: string) => data?.corrections.find((x) => x.id === id);
  const view = (c: CaseItem) => {
    if (c.key.startsWith("t-")) { const t = tk(c.id); return { title: c.type === "dispute" ? "Xonadon e’tirozi" : ticketCategories[t?.category ?? ""] ?? "Murojaat", place: t?.households ? `${t.households.streets?.name ?? ""}, ${t.households.house_number}-uy` : "—", who: t?.responsible_team ?? "Dispetcher", street: t?.households?.street_id ?? null }; }
    if (c.type === "dispute") { const d = dp(c.id); return { title: "Xonadon e’tirozi", place: d?.households ? `${d.households.streets?.name ?? ""}, ${d.households.house_number}-uy` : "—", who: "Dispetcher", street: null }; }
    const x = cr(c.id); const h = x?.collection_events?.households; return { title: "Haydovchi tuzatishi", place: h ? `${h.streets?.name ?? ""}, ${h.house_number}-uy` : "—", who: "Dispetcher", street: null };
  };
  const list = (data?.cases ?? []).filter((c) => c.status === status && (type === "all" || c.type === type));
  const count = (s: CaseStatus) => (data?.cases ?? []).filter((c) => c.status === s && (type === "all" || c.type === type)).length;
  const openIt = (c: CaseItem) => { run.reset(); setOpen(c); setA(c.key.startsWith("t-") ? tk(c.id)?.latest_update ?? "" : c.type === "dispute" ? dp(c.id)?.follow_up_note ?? "" : ""); setB(""); setFollowup(tk(c.id)?.follow_up_route_id ?? "none"); setReopen(true); };

  const t = open?.key.startsWith("t-") ? tk(open.id) : undefined;
  const d = open && open.key.startsWith("d-") ? dp(open.id) : undefined;
  const c = open?.type === "correction" ? cr(open.id) : undefined;
  const v = open ? view(open) : null;
  return (
    <Section title="Murojaatlar">
      <div className="mb-3 flex flex-wrap gap-2">
        <div role="group" aria-label="Holat filtri" className="flex flex-wrap gap-1">
          {(["new", "in_review", "resolved"] as const).map((s) => <Button key={s} size="sm" variant={status === s ? "default" : "outline"} aria-pressed={status === s} onClick={() => setStatus(s)}>{statusText[s]} ({q.isLoading ? "…" : count(s)})</Button>)}
        </div>
        <Select value={type} onValueChange={(x) => setType(x as "all" | CaseType)}><SelectTrigger aria-label="Murojaat turi" className="h-8 sm:w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Barcha turlar</SelectItem>{(Object.keys(typeText) as CaseType[]).map((k) => <SelectItem key={k} value={k}>{typeText[k]}</SelectItem>)}</SelectContent></Select>
      </div>
      {q.isLoading && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
      {q.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)} <Button variant="link" onClick={() => q.refetch()}>Qayta urinish</Button></p>}
      {q.isSuccess && list.length === 0 && <p className="text-sm text-muted-foreground">Bu bo‘limda murojaat yo‘q.</p>}
      <ul className="divide-y" data-testid="case-list">
        {list.map((c) => { const x = view(c); return (
          <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
            <div className="min-w-0">
              <p className="font-semibold">{x.title}</p>
              <p className="truncate text-sm text-muted-foreground">{x.place} · {fmtAgo(c.created_at)}</p>
              <p className="text-xs text-muted-foreground">{statusText[c.status]} · Mas’ul: {x.who}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => openIt(c)}>Ko‘rib chiqish</Button>
          </li>); })}
      </ul>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{v?.title}</DialogTitle>
            <DialogDescription>{v?.place} · {open ? fmtDateTime(open.created_at) : ""}. Asl yozuvlar o‘zgarmaydi.</DialogDescription>
          </DialogHeader>
          {t && <div className="space-y-2 text-sm">
            <p>{t.description}</p>
            <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Texnik tafsilotlar</summary><p>OK-{String(t.ticket_number).padStart(6, "0")} · {ticketStatuses[t.status]}</p>{t.route_id && <p>Reys ID {t.route_id}</p>}{t.collection_event_id && <p>Yozuv ID {t.collection_event_id}</p>}{t.dispute_id && <p>E’tiroz ID {t.dispute_id}</p>}</details>
            {t.resolution_note && <p className="text-status-green">Yechim: {t.resolution_note}</p>}
            {t.status !== "resolved" && <>
              <Label htmlFor="case-update">So‘nggi yangilik</Label><Textarea id="case-update" value={a} onChange={(e) => setA(e.target.value)} />
              <Label htmlFor="case-resolution">Hal qilish izohi</Label><Textarea id="case-resolution" value={b} onChange={(e) => setB(e.target.value)} />
              <Label>Qayta yig‘ish reysi</Label>
              <Select value={followup} onValueChange={setFollowup}><SelectTrigger aria-label="Qayta yig‘ish reysi"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Tanlanmagan</SelectItem>{routes.data?.filter((r) => r.route_streets.some((s) => s.street_id === t.households?.street_id)).map((r) => <SelectItem key={r.id} value={r.id}>{fmtWindow(r.planned_start_at, r.planned_end_at)}</SelectItem>)}</SelectContent></Select>
              {v?.street && <Button variant="link" className="h-auto px-0" onClick={() => { if (v.street) onSchedule(v.street); setOpen(null); }}>Qayta yig‘ishni rejalashtirish</Button>}
            </>}
          </div>}
          {d && <div className="space-y-2 text-sm">
            <div className="rounded-md bg-muted p-3"><p><strong>Haydovchi:</strong> {d.collection_events ? outcomeLabel[d.collection_events.driver_outcome] : "—"} · {fmtDateTime(d.collection_events?.driver_recorded_at)}</p><p className="mt-1"><strong>Xonadon:</strong> “{d.description}” · {disputeStatusLabel[d.status]}</p></div>
            {d.status !== "resolved" && <>
              <Label htmlFor="case-fu">Keyingi qadam</Label><Textarea id="case-fu" value={a} onChange={(e) => setA(e.target.value)} />
              <Label htmlFor="case-res">Hal qilish izohi</Label><Textarea id="case-res" value={b} onChange={(e) => setB(e.target.value)} />
              <label className="flex items-center gap-2"><Switch checked={reopen} onCheckedChange={setReopen} /> Qayta olib ketish uchun yangi so‘rov ochish</label>
            </>}
          </div>}
          {c && <div className="space-y-2 text-sm">
            <p>{outcomeLabel[c.original_outcome]} → {outcomeLabel[c.new_outcome]} · {corrStatus[c.status]}</p>
            <p className="text-muted-foreground">Sabab: {c.reason}</p>
            {c.review_note && <p className="text-muted-foreground">Qaror: {c.review_note}</p>}
            {c.status === "pending_review" && <><Label htmlFor="case-note">Qaror izohi</Label><Textarea id="case-note" value={a} onChange={(e) => setA(e.target.value)} /></>}
          </div>}
          {run.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(run.error)}</p>}
          <DialogFooter className="flex-wrap gap-2">
            {t && t.status !== "resolved" && <>
              <Button variant="outline" disabled={run.isPending || a.trim().length < 3} onClick={() => run.mutate({ kind: "ticket", status: "in_review" })}>Ko‘rib chiqilmoqda</Button>
              <Button variant="outline" disabled={run.isPending || followup === "none" || a.trim().length < 3} onClick={() => run.mutate({ kind: "ticket", status: "follow_up_scheduled" })}>Qayta yig‘ish belgilandi</Button>
              <Button disabled={run.isPending || a.trim().length < 3 || b.trim().length < 3} onClick={() => run.mutate({ kind: "ticket", status: "resolved" })}>Hal qilindi</Button>
            </>}
            {d && d.status !== "resolved" && <>
              <Button variant="outline" disabled={run.isPending} onClick={() => run.mutate({ kind: "dispute", status: "in_review" })}>Ko‘rib chiqishga olish</Button>
              <Button disabled={run.isPending || b.trim().length < 3} onClick={() => run.mutate({ kind: "dispute", status: "resolved" })}>Hal qilindi</Button>
            </>}
            {c?.status === "pending_review" && <>
              <Button variant="outline" disabled={run.isPending || a.trim().length < 3} onClick={() => run.mutate({ kind: "correction", status: "", approve: false })}>Rad etish</Button>
              <Button disabled={run.isPending || a.trim().length < 3} onClick={() => run.mutate({ kind: "correction", status: "", approve: true })}>Tasdiqlash</Button>
            </>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

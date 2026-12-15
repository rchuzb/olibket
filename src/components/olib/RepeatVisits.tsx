import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage } from "@/lib/format";
import { localDay } from "@/lib/operations";
import { repeatClassLabel, repeatReasons, repeatSummary, type RepeatClass } from "@/lib/services";

export type RepeatSeed = { title: string; date: string; baselineTrips: number; comparisonTrips: number; baselineKm: number; comparisonKm: number };

/** Records why a street was visited again and separates necessary trips from potentially avoidable ones. */
export function RepeatVisits({ from, to, onUse }: { from: string; to: string; onUse: (seed: RepeatSeed) => void }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["repeat-visits", from, to],
    queryFn: async () => {
      const [visits, streets] = await Promise.all([
        supabase.from("repeat_visits").select("*").gte("visit_date", from).lte("visit_date", to).order("visit_date", { ascending: false }).limit(500),
        supabase.from("streets").select("id,name").order("name"),
      ]);
      if (visits.error) throw visits.error;
      if (streets.error) throw streets.error;
      return { visits: visits.data, streets: streets.data };
    },
  });
  const today = localDay(new Date().toISOString());
  const empty = { visit_date: today, street_id: "", reason: "capacity_full", classification: "avoidable", extra_km: "", extra_minutes: "", note: "" };
  const [f, setF] = useState(empty);
  const [id, setId] = useState(() => crypto.randomUUID());
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("record_repeat_visit", { p_id: id, p_data: f });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Takroriy qatnov qayd etildi"); setId(crypto.randomUUID()); setF({ ...empty, visit_date: f.visit_date }); qc.invalidateQueries({ queryKey: ["repeat-visits"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const fixed = repeatReasons[f.reason]?.cls ?? null;
  const s = repeatSummary(q.data?.visits ?? []);
  const streetName = (sid: string | null) => q.data?.streets.find((x) => x.id === sid)?.name ?? "Ko‘cha ko‘rsatilmagan";
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Bir ko‘chaga qayta borish sababini qayd eting. Sig‘im, majburiy muddat yoki nosozlik sababli qatnovlar zarur hisoblanadi va isrof sifatida ko‘rsatilmaydi.</p>
      <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="space-y-1"><Label htmlFor="rv-date">Sana</Label><Input id="rv-date" type="date" max={today} required value={f.visit_date} onChange={(e) => setF({ ...f, visit_date: e.target.value })} /></div>
        <div className="space-y-1"><Label>Ko‘cha</Label>
          <Select value={f.street_id} onValueChange={(v) => setF({ ...f, street_id: v })}><SelectTrigger aria-label="Takroriy qatnov ko‘chasi"><SelectValue placeholder="Tanlang" /></SelectTrigger><SelectContent>{(q.data?.streets ?? []).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="space-y-1"><Label>Sabab</Label>
          <Select value={f.reason} onValueChange={(v) => setF({ ...f, reason: v })}><SelectTrigger aria-label="Takroriy qatnov sababi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(repeatReasons).map(([v, r]) => <SelectItem key={v} value={v}>{r.label}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="space-y-1"><Label>Toifa</Label>
          {fixed ? <p className="flex h-9 items-center text-sm font-medium">{repeatClassLabel[fixed]}</p> : (
            <Select value={f.classification} onValueChange={(v) => setF({ ...f, classification: v })}><SelectTrigger aria-label="Takroriy qatnov toifasi"><SelectValue /></SelectTrigger><SelectContent>{(Object.entries(repeatClassLabel) as [RepeatClass, string][]).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
          )}
        </div>
        <div className="space-y-1"><Label htmlFor="rv-km">Qo‘shimcha masofa, km</Label><Input id="rv-km" inputMode="decimal" value={f.extra_km} onChange={(e) => setF({ ...f, extra_km: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="rv-min">Qo‘shimcha vaqt, daqiqa</Label><Input id="rv-min" inputMode="numeric" value={f.extra_minutes} onChange={(e) => setF({ ...f, extra_minutes: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="rv-note">Izoh{f.reason === "other" ? "" : " (ixtiyoriy)"}</Label><Input id="rv-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <div className="flex items-end"><Button type="submit" disabled={save.isPending || !f.street_id}>{save.isPending && <Loader2 className="animate-spin" />} Qayd etish</Button></div>
      </form>
      {q.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([["Jami takroriy qatnov", s.total], ["Zarur qatnovlar", s.necessary], ["Oldini olish mumkin edi", s.avoidable], ["Oldini olish mumkin bo‘lgan masofa", `${s.avoidableKm.toLocaleString("uz-UZ")} km`]] as const).map(([label, v]) => (
          <div key={label} className="rounded-lg border bg-card p-4"><dd className="font-display text-2xl font-extrabold">{v}</dd><dt className="text-sm text-muted-foreground">{label}</dt></div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">Davr: {from} – {to}. Faqat dispetcher qayd etgan qatnovlar hisoblanadi{s.withoutKm > 0 ? `; ${s.withoutKm} ta qatnovda masofa kiritilmagan, shuning uchun masofa yig‘indisi to‘liq emas` : ""}. “Oldini olish mumkin edi” — tejam kafolati emas, tekshiriladigan imkoniyat.</p>
      <Button variant="outline" disabled={s.total === 0} onClick={() => onUse({ title: `Takroriy qatnovlar ${from} – ${to}`, date: to, baselineTrips: s.total, comparisonTrips: s.necessary, baselineKm: s.totalKm, comparisonKm: s.necessaryKm })}>Iqtisodiy hisobga o‘tkazish</Button>
      {(q.data?.visits.length ?? 0) > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b"><th className="p-3 font-medium">Sana</th><th className="p-3 font-medium">Ko‘cha</th><th className="p-3 font-medium">Sabab</th><th className="p-3 font-medium">Toifa</th><th className="p-3 font-medium">Km</th><th className="p-3 font-medium">Daqiqa</th><th className="p-3 font-medium">Izoh</th></tr></thead>
            <tbody>
              {q.data?.visits.map((v) => (
                <tr key={v.id} className="border-b last:border-0">
                  <td className="p-3 whitespace-nowrap">{v.visit_date}</td><td className="p-3">{streetName(v.street_id)}{v.is_demo ? " · DEMO" : ""}</td><td className="p-3">{repeatReasons[v.reason]?.label ?? v.reason}</td>
                  <td className={`p-3 ${v.classification === "avoidable" ? "text-status-warn" : ""}`}>{repeatClassLabel[v.classification as RepeatClass] ?? v.classification}</td>
                  <td className="p-3">{v.extra_km ?? "—"}</td><td className="p-3">{v.extra_minutes ?? "—"}</td><td className="p-3">{v.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

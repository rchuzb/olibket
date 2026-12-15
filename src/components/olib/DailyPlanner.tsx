import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Check, Loader2, Save, Sparkles, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { planDay, type CopilotDataset, type DayPlan } from "@/lib/copilot";
import { errorMessage, fmtWindow, isoToTashkentLocal, tashkentLocalToIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCopilotRefresh } from "./useCopilot";

const kgText = (n: number) => `${Math.round(n).toLocaleString("uz-UZ")} kg`;
const kmText = (n: number | null) => (n === null ? "hisoblanmadi" : `${n.toFixed(1)} km`);

/** "AQILLI REJALASHTIRISH": a proposed plan for every eligible street; nothing is scheduled until a person approves it. */
export function DailyPlanner({ data }: { data: CopilotDataset }) {
  const refresh = useCopilotRefresh();
  const [start, setStart] = useState(() => isoToTashkentLocal(new Date(Date.now() + 3600000).toISOString()));
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [planId, setPlanId] = useState(() => crypto.randomUUID());
  const [removed, setRemoved] = useState<string[]>([]);
  const trips = useMemo(() => plan?.trips.filter((t) => !removed.includes(t.id)) ?? [], [plan, removed]);
  const name = (id: string) => data.vehicles.find((v) => v.id === id)?.display_name ?? "Transport";
  const driver = (id: string) => data.drivers.find((d) => d.id === id)?.full_name || "Haydovchi";
  const pending = data.recommendations.filter((r) => r.plan_id && r.status === "draft");
  const pendingPlan = pending[0]?.plan_id ?? null;

  const generate = () => {
    if (!start) return;
    setPlan(planDay(data, { start: tashkentLocalToIso(start) }));
    setRemoved([]);
    setPlanId(crypto.randomUUID());
  };
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("save_daily_plan", {
        p_plan: planId,
        p_trips: trips.map((t) => ({ id: t.id, household_ids: t.stops.flatMap((s) => s.householdIds), vehicle_id: t.vehicleId, driver_id: t.driverId, start: t.start, end: t.end, distance_km: t.km })),
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Reja loyihasi saqlandi. Tasdiqlash kutilmoqda."); setPlan(null); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const review = useMutation({
    mutationFn: async (approve: boolean) => {
      if (!pendingPlan) throw new Error("Reja topilmadi");
      const { error } = await supabase.rpc("review_daily_plan", { p_plan: pendingPlan, p_approve: approve, p_note: approve ? "Dispetcher rejani tasdiqladi" : "Dispetcher rejani rad etdi" });
      if (error) throw error;
      return approve;
    },
    onSuccess: (approve) => { toast.success(approve ? "Reja tasdiqlandi: reyslar jadvalga qo‘shildi" : "Reja rad etildi"); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const planKm = trips.reduce<number | null>((n, t) => (n === null || t.km === null ? null : n + t.km), 0);
  const savedKm = plan && plan.baseline.km !== null && planKm !== null && removed.length === 0 ? plan.baseline.km - planKm : null;
  return (
    <section aria-label="Kunlik aqlli reja" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Kunlik reja</h2>
          <p className="text-sm text-muted-foreground">Barcha mos ko‘chalar uchun sig‘im, majburiy muddat va bandlikni hisobga olgan reja taklifi. Tasdiqlamaguningizcha hech narsa jadvalga qo‘shilmaydi.</p>
        </div>
        <div className="w-full sm:w-52">
          <Label htmlFor="day-start">Birinchi reys · Toshkent</Label>
          <Input id="day-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <Button size="lg" onClick={generate} disabled={!start}><Sparkles /> AQILLI REJALASHTIRISH</Button>
      </div>

      {pending.length > 0 && !plan && (
        <div className="rounded-lg border border-primary/40 bg-accent/40 p-4">
          <p className="font-semibold">Tasdiq kutayotgan reja: {pending.length} ta reys, jami {kgText(pending.reduce((n, r) => n + r.estimated_kg, 0))}</p>
          <p className="mt-1 text-sm text-muted-foreground">Har bir reys pastdagi “Saqlangan tavsiyalar” ro‘yxatida alohida ko‘rinadi va alohida tasdiqlanishi yoki rad etilishi mumkin.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={review.isPending} onClick={() => review.mutate(true)}>{review.isPending ? <Loader2 className="animate-spin" /> : <Check />} Rejani tasdiqlash</Button>
            <Button variant="outline" disabled={review.isPending} onClick={() => review.mutate(false)}><X /> Rejani rad etish</Button>
          </div>
        </div>
      )}

      {plan && (
        <div className="space-y-4">
          {plan.missing.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-status-warn-soft p-3 text-sm text-status-warn">
              {plan.missing.map((m) => <li key={m} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{m}</li>)}
            </ul>
          )}
          {plan.trips.length === 0 ? (
            <p className="text-sm">Yangi reys talab qiladigan ko‘cha topilmadi yoki mos transport va haydovchi yo‘q.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
                <div className="rounded-lg border p-3"><dt className="text-muted-foreground">Reyslar</dt><dd className="font-display text-xl font-bold">{trips.length}</dd></div>
                <div className="rounded-lg border p-3"><dt className="text-muted-foreground">Taxminiy yuk</dt><dd className="font-display text-xl font-bold">{kgText(trips.reduce((n, t) => n + t.kg, 0))}</dd></div>
                <div className="rounded-lg border p-3"><dt className="text-muted-foreground">Poligonga qatnovlar</dt><dd className="font-display text-xl font-bold">{trips.length}</dd></div>
                <div className="rounded-lg border p-3"><dt className="text-muted-foreground">Masofa (to‘g‘ri chiziq)</dt><dd className="font-display text-xl font-bold">{kmText(planKm)}</dd></div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Hisoblangan prognoz{data.organization?.is_demo ? " · DEMO" : ""}. Masofa: avtobaza → ko‘chalar → poligon → keyingi reys → avtobaza, nuqtalar orasidagi to‘g‘ri chiziq bo‘yicha taxmin; yo‘l tarmog‘i bo‘yicha marshrut emas.
                {plan.baseline.km !== null && planKm !== null && removed.length === 0 && (
                  <> Faraziy taqqoslash — har bir ko‘chaga alohida qatnov: {plan.baseline.trips} ta qatnov, {kmText(plan.baseline.km)}. {savedKm !== null && savedKm >= 0 ? `Reja ${savedKm.toFixed(1)} km kamroq.` : `Reja ${Math.abs(savedKm ?? 0).toFixed(1)} km ko‘proq (qo‘shimcha xarajat).`} Bu o‘lchangan tejam emas.</>
                )}
              </p>
              <ol className="grid gap-3 lg:grid-cols-2">
                {trips.map((t) => (
                  <li key={t.id} className="rounded-lg border p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                      <p className="font-semibold">{t.tripNo}-reys · {name(t.vehicleId)}{t.stops.some((s) => s.urgent) && <span className="ml-2 text-xs font-bold text-destructive">MAJBURIY MUDDAT</span>}</p>
                      <Button size="sm" variant="ghost" aria-label={`${t.tripNo}-reysni rejadan chiqarish`} onClick={() => setRemoved((r) => [...r, t.id])}><Trash2 /></Button>
                    </div>
                    <p className="text-sm text-muted-foreground">{driver(t.driverId)} · {fmtWindow(t.start, t.end)}</p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {t.stops.map((s, i) => (
                        <li key={s.streetId}>{i + 1}. {s.name}{s.isDemo ? " [DEMO]" : ""} — {s.houses}, {s.households} ta xonadon, {kgText(s.kg)}. <span className="text-muted-foreground">{s.reason}</span></li>
                      ))}
                      <li className="text-muted-foreground">{t.stops.length + 1}. {data.organization?.disposal_name ?? "Poligon"} — yuk tushirish</li>
                    </ul>
                    <p className="mt-2 text-sm">Yuk {kgText(t.kg)} / foydali sig‘im {kgText(t.capacity)} · bo‘sh qoladi {kgText(t.capacity - t.kg)}</p>
                    <p className="text-xs text-muted-foreground">Masofa {kmText(t.km)} · yoqilg‘i {t.fuelL === null ? "hisoblanmadi" : `${t.fuelL.toFixed(1)} l`} (taxmin)</p>
                  </li>
                ))}
              </ol>
            </>
          )}
          {plan.splits.length > 0 && (
            <div>
              <h3 className="font-display text-base font-bold">Ko‘chani reyslarga taqsimlash</h3>
              <p className="text-sm text-muted-foreground">Taxminiy yuki bitta transportning foydali sig‘imidan katta ko‘chalar xonadon guruhlariga bo‘lindi. Har bir xonadon faqat bitta reysda.</p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[32rem] text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Ko‘cha</th><th>Xonadon guruhi</th><th>Xonadonlar</th><th>Taxminiy yuk</th><th>Reys</th></tr></thead>
                  <tbody>
                    {plan.splits.flatMap((s) => s.parts.map((p, i) => (
                      <tr key={`${s.streetId}-${p.tripNo}`} className="border-b">
                        <td className="py-2 pr-3">{i === 0 ? `${s.name} (${kgText(s.totalKg)})` : ""}</td>
                        <td className="pr-3">{p.houses}</td><td className="pr-3">{p.households}</td><td className="pr-3">{kgText(p.kg)}</td>
                        <td>{p.tripNo}-reys{removed.includes(plan.trips[p.tripNo - 1]?.id ?? "") ? " (rejadan chiqarilgan)" : ""}</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {plan.exceptions.length > 0 && (
            <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm">
              <p className="font-semibold text-destructive">Dispetcher ko‘rib chiqishi kerak</p>
              {plan.exceptions.map((e) => <p key={e.streetId + e.house}>{e.name}, {e.house}-uy: taxminiy {kgText(e.kg)} — hech bir transportning foydali sig‘imiga sig‘maydi. Rejaga kiritilmadi.</p>)}
            </div>
          )}
          {plan.unplanned.length > 0 && (
            <div className="rounded-lg bg-status-warn-soft p-3 text-sm text-status-warn">
              <p className="font-semibold">Bugungi smenaga sig‘madi</p>
              {plan.unplanned.map((u) => <p key={u.streetId}>{u.name}: {u.households} ta xonadon, {kgText(u.kg)} — keyingi smenaga rejalashtiring yoki qo‘shimcha transport biriktiring.</p>)}
            </div>
          )}
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button disabled={trips.length === 0 || save.isPending} onClick={() => save.mutate()}>{save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Rejani tasdiqlashga saqlash</Button>
            <Button variant="outline" onClick={() => setPlan(null)}><X /> Taklifni bekor qilish</Button>
          </div>
        </div>
      )}
    </section>
  );
}

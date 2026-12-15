import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  Save,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  availableDrivers,
  availableVehicles,
  planGroups,
  priority,
  usableCapacity,
  type CopilotDataset,
  type Recommendation,
} from "@/lib/copilot";
import { errorMessage, fmtWindow, isoToTashkentLocal, tashkentLocalToIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCopilotRefresh } from "./useCopilot";
import { DailyPlanner } from "./DailyPlanner";
export function CopilotPlanner({ data }: { data: CopilotDataset }) {
  const refresh = useCopilotRefresh();
  const [mode, setMode] = useState<"copilot" | "manual">("copilot");
  const [scope, setScope] = useState("demo");
  const [vehicle, setVehicle] = useState("");
  const [driver, setDriver] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftKey, setDraftKey] = useState(() => crypto.randomUUID());
  const [start, setStart] = useState(() =>
    isoToTashkentLocal(new Date(Date.now() + 3600000).toISOString()),
  );
  const [end, setEnd] = useState(() =>
    isoToTashkentLocal(new Date(Date.now() + 3 * 3600000).toISOString()),
  );
  const startIso = start ? tashkentLocalToIso(start) : "";
  const endIso = end ? tashkentLocalToIso(end) : "";
  const vehicles = availableVehicles(data, startIso, endIso).filter(
    (v) => scope === "all" || v.is_demo === (scope === "demo"),
  );
  const drivers = availableDrivers(data, startIso, endIso);
  const v = data.vehicles.find((x) => x.id === vehicle);
  const streets = data.streets.filter((s) => scope === "all" || s.is_demo === (scope === "demo"));
  const groups = useMemo(
    () => (v ? planGroups(streets, v) : { groups: [], needsSplit: [] }),
    [streets, v],
  );
  const kg = selected.reduce(
    (n, id) => n + (data.streets.find((s) => s.street_id === id)?.estimated_kg ?? 0),
    0,
  );
  const remaining = v ? usableCapacity(v) : null;
  /** Whole-street trips cannot carry these; the daily plan splits them by household. */
  const oversized = (s: { estimated_kg: number }) => remaining !== null && s.estimated_kg > remaining;
  const canSave =
    selected.length > 0 &&
    !!v &&
    drivers.some((d) => d.id === driver) &&
    vehicles.some((x) => x.id === vehicle) &&
    remaining !== null &&
    kg <= remaining &&
    startIso < endIso;
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("save_ai_recommendation", {
        p_id: editing ?? draftKey,
        p_streets: selected,
        p_vehicle: vehicle,
        p_driver: driver,
        p_start: startIso,
        p_end: endIso,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Reys loyihasi saqlandi. Tasdiqlash kutilmoqda.");
      setSelected([]);
      setEditing(null);
      setDraftKey(crypto.randomUUID());
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const review = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) => {
      const { error } = await supabase.rpc("review_ai_recommendation", {
        p_id: id,
        p_approve: approve,
        p_note: approve ? "Dispetcher tasdiqladi" : "Dispetcher rad etdi",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Qaror saqlandi");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const edit = (a: Recommendation) => {
    setEditing(a.id);
    setVehicle(a.vehicle_id);
    setDriver(a.driver_id);
    setSelected(a.street_ids);
    setStart(isoToTashkentLocal(a.planned_start_at));
    setEnd(isoToTashkentLocal(a.planned_end_at));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2 text-sm">
          <ShieldCheck className="size-5 text-primary" />
          <span>Har bir reys inson tomonidan tasdiqlanadi</span>
        </div>
        <div className="flex gap-1" role="group" aria-label="Boshqaruv rejimi">
          <Button
            size="sm"
            variant={mode === "copilot" ? "default" : "outline"}
            onClick={() => setMode("copilot")}
          >
            AI Copilot
          </Button>
          <Button
            size="sm"
            variant={mode === "manual" ? "default" : "outline"}
            onClick={() => setMode("manual")}
          >
            Qo‘lda
          </Button>
        </div>
      </div>
      <div id="kunlik-reja" className="scroll-mt-28"><DailyPlanner data={data} /></div>
      <section aria-label="Reys rejalashtirish" className="space-y-4">
        <h2 className="font-display text-lg font-bold">Bitta reysni qo‘lda tuzish</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-44">
            <Label>Ma’lumotlar</Label>
            <Select
              value={scope}
              onValueChange={(x) => {
                setScope(x);
                setSelected([]);
                setVehicle("");
              }}
            >
              <SelectTrigger aria-label="Ma’lumot turi">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="demo">DEMO</SelectItem>
                <SelectItem value="real">Haqiqiy</SelectItem>
                <SelectItem value="all">Barchasi</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-full sm:w-52">
            <Label htmlFor="plan-start">Boshlanish · Toshkent</Label>
            <Input
              id="plan-start"
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-52">
            <Label htmlFor="plan-end">Tugash · Toshkent</Label>
            <Input
              id="plan-end"
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Transport</Label>
            <Select value={vehicle} onValueChange={setVehicle}>
              <SelectTrigger aria-label="Reys transporti">
                <SelectValue placeholder="Transport tanlang" />
              </SelectTrigger>
              <SelectContent>
                {vehicles.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.display_name} · {x.payload_capacity_kg} kg
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {vehicles.length === 0 && (
              <p className="mt-1 text-xs text-status-warn">
                Bu vaqtda sig‘imi ma’lum, mos transport yo‘q.
              </p>
            )}
          </div>
          <div>
            <Label>Haydovchi</Label>
            <Select value={driver} onValueChange={setDriver}>
              <SelectTrigger aria-label="Reys haydovchisi">
                <SelectValue placeholder="Haydovchi tanlang" />
              </SelectTrigger>
              <SelectContent>
                {drivers.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.full_name || "Haydovchi"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {drivers.length === 0 && (
              <p className="mt-1 text-xs text-status-warn">Bu vaqtda bo‘sh haydovchi yo‘q.</p>
            )}
          </div>
        </div>
        {mode === "copilot" && v && (
          <div className="border-l-2 border-primary pl-4">
            <h2 className="font-display text-lg font-bold">AI tavsiyalari</h2>
            <p className="text-sm text-muted-foreground">
              {groups.groups.length} ta sig‘imga mos guruh · geografik yaqinlik taxmini,
              tasdiqlangan yo‘l masofasi emas.
            </p>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              {groups.groups.map((g, i) => (
                <article
                  key={g.map((x) => x.street_id).join()}
                  className="rounded-lg border bg-card p-4"
                >
                  <p className="text-xs font-semibold text-primary">
                    {g.some((x) => priority(x).urgent) ? "SHOSHILINCH" : "TAVSIYA"} ·{" "}
                    {g.every((x) => x.is_demo) ? "DEMO" : "TAXMIN"}
                  </p>
                  <h3 className="mt-1 font-semibold">{g.map((s) => s.name).join(" → ")}</h3>
                  <p className="mt-2 text-sm">
                    Taxminiy {Math.round(g.reduce((n, s) => n + s.estimated_kg, 0))} kg ·{" "}
                    {v.payload_capacity_kg} kg sig‘im
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {g
                      .map((x) => priority(x).reason)
                      .filter((x, i, a) => a.indexOf(x) === i)
                      .join(". ")}
                    .
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setSelected(g.map((s) => s.street_id))}
                  >
                    Guruhni tanlash <ChevronDown />
                  </Button>
                </article>
              ))}
            </div>
            {groups.groups.length === 0 && (
              <p className="mt-2 text-sm">Yangi reys uchun mos ko‘cha aniqlanmadi.</p>
            )}
            {groups.needsSplit.length > 0 && (
              <div className="mt-3 rounded-lg bg-accent p-3 text-sm text-accent-foreground">
                <p>
                  {groups.needsSplit.map((s) => `${s.name} (${Math.round(s.estimated_kg)} kg)`).join(", ")} bitta reysga sig‘maydi.
                  Bu ko‘chalar rad etilmaydi: “AQILLI REJALASHTIRISH” ularni xonadon guruhlariga bo‘lib, bir nechta reysga taqsimlaydi.
                </p>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => document.getElementById("kunlik-reja")?.scrollIntoView({ behavior: "smooth" })}>
                  Kunlik rejaga o‘tish
                </Button>
              </div>
            )}
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2">Ko‘cha</th>
                <th>Uylar</th>
                <th>Taxminiy yuk</th>
                <th>Ustuvorlik</th>
              </tr>
            </thead>
            <tbody>
              {streets.map((s) => (
                <tr key={s.street_id} className="border-b">
                  <td className="py-3 pr-3">
                    <label className="flex items-center gap-2">
                      <Checkbox
                        checked={selected.includes(s.street_id)}
                        disabled={!!s.next_route_id || oversized(s)}
                        onCheckedChange={(c) =>
                          setSelected((a) =>
                            c ? [...a, s.street_id] : a.filter((id) => id !== s.street_id),
                          )
                        }
                      />
                      <span>
                        {s.name}
                        {s.is_demo && <span className="ml-1 text-xs text-status-warn">DEMO</span>}
                        {oversized(s) && <span className="ml-1 text-xs text-muted-foreground">· bitta reysga sig‘maydi — kunlik rejada bo‘linadi</span>}
                      </span>
                    </label>
                  </td>
                  <td className="pr-3">
                    {s.demand_households}/{s.active_households}
                  </td>
                  <td className="pr-3 whitespace-nowrap">{Math.round(s.estimated_kg)} kg</td>
                  <td className={priority(s).urgent ? "text-destructive" : ""}>
                    {s.next_route_id ? "Reysga biriktirilgan" : priority(s).reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-y bg-accent/40 px-3 py-4">
          <div>
            <p className="font-semibold">Taxminiy jami: {Math.round(kg)} kg</p>
            <p className="text-sm text-muted-foreground">
              Qolgan sig‘im: {remaining === null ? "noma’lum" : `${Math.round(remaining - kg)} kg`}{" "}
              · yo‘l masofasi va yoqilg‘i tejami hali hisoblanmagan
            </p>
          </div>
          <Button disabled={!canSave || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            {editing ? "Tahrirni saqlash" : "Reys loyihasini saqlash"}
          </Button>
        </div>
        {kg > (remaining ?? Infinity) && (
          <p role="alert" className="text-sm text-destructive">
            Yuk sig‘imdan oshgan. Ko‘chalarni boshqa reysga ajrating.
          </p>
        )}
      </section>
      <section className="border-t pt-5">
        <h2 className="font-display text-lg font-bold">Saqlangan tavsiyalar</h2>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {data.recommendations.map((a) => (
            <article key={a.id} className="rounded-lg border bg-card p-4">
              <div className="flex justify-between gap-2">
                <span className="text-xs font-semibold text-primary">
                  {a.is_demo ? "DEMO · " : ""}
                  {a.priority === "urgent" ? "SHOSHILINCH" : "TAVSIYA"}
                </span>
                <span className="text-xs">
                  {a.status === "draft"
                    ? "Tasdiq kutilmoqda"
                    : a.status === "approved"
                      ? "Tasdiqlangan"
                      : "Rad etilgan"}
                </span>
              </div>
              <h3 className="mt-2 font-semibold">
                {a.trip_no ? `${a.trip_no}-reys · ` : ""}
                {a.household_ids ? `${a.household_ids.length} ta xonadon · ` : ""}
                {a.street_ids
                  .map((id) => data.streets.find((s) => s.street_id === id)?.name ?? "Ko‘cha")
                  .join(" → ")}
              </h3>
              <p className="mt-2 text-sm">{a.explanation}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                <Truck className="mr-1 inline size-3.5" />
                {data.vehicles.find((v) => v.id === a.vehicle_id)?.display_name} ·{" "}
                {data.drivers.find((d) => d.id === a.driver_id)?.full_name}
              </p>
              <p className="text-xs text-muted-foreground">
                <Clock className="mr-1 inline size-3.5" />
                {fmtWindow(a.planned_start_at, a.planned_end_at)}
              </p>
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer">Batafsil ko‘rish</summary>
                <p className="mt-1">
                  Taxminiy yuk: {Math.round(a.estimated_kg)} kg. Sig‘im va bandlik tasdiqlash
                  vaqtida yana tekshiriladi. Yo‘l masofasi tasdiqlanmagan. Uylar xizmat
                  ko‘rsatilmaguncha bajarilgan deb belgilanmaydi.
                </p>
              </details>
              {a.status === "draft" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={review.isPending}
                    onClick={() => review.mutate({ id: a.id, approve: true })}
                  >
                    <Check />
                    Tasdiqlash
                  </Button>
                  {!a.household_ids && (
                    <Button size="sm" variant="outline" onClick={() => edit(a)}>
                      Tahrirlash
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={review.isPending}
                    onClick={() => review.mutate({ id: a.id, approve: false })}
                  >
                    <X />
                    Rad etish
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
        {data.recommendations.length === 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            <Info className="mr-1 inline size-4" />
            Hali saqlangan tavsiya yo‘q.
          </p>
        )}
      </section>
    </div>
  );
}

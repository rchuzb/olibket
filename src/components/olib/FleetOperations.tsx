import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Check, Loader2, Truck, Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  availableVehicles,
  capacityState,
  usableCapacity,
  type CopilotDataset,
  type FleetVehicle,
} from "@/lib/copilot";
import { errorMessage, fmtDateTime, isoToTashkentLocal, tashkentLocalToIso } from "@/lib/format";
import { routeNo } from "@/lib/timeliness";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCopilotRefresh } from "./useCopilot";
const states: Record<string, string> = {
  low: "Kam yuklangan",
  normal: "Me’yorida",
  near_full: "To‘lishga yaqin",
  prohibited: "Sig‘im oshgan — taqiqlangan",
  unknown: "Sig‘im kiritilmagan",
};
export function FleetOperations({
  data,
  incidents = false,
}: {
  data: CopilotDataset;
  incidents?: boolean;
}) {
  const refresh = useCopilotRefresh();
  const [editing, setEditing] = useState<FleetVehicle | null>(null);
  const [capacity, setCapacity] = useState("");
  const [margin, setMargin] = useState("");
  const [fuel, setFuel] = useState("");
  const [date, setDate] = useState("");
  const [incident, setIncident] = useState<string | null>(null);
  const [replacement, setReplacement] = useState("");
  const [start, setStart] = useState(() =>
    isoToTashkentLocal(new Date(Date.now() + 1800000).toISOString()),
  );
  const [end, setEnd] = useState(() =>
    isoToTashkentLocal(new Date(Date.now() + 3 * 3600000).toISOString()),
  );
  const startIso = start ? tashkentLocalToIso(start) : "";
  const endIso = end ? tashkentLocalToIso(end) : "";
  const b = data.incidents.find((x) => x.id === incident);
  const choices = b
    ? availableVehicles(data, startIso, endIso, b.route_id).filter(
        (v) => v.id !== b.vehicle_id && (usableCapacity(v) ?? -1) >= b.remaining_kg,
      )
    : [];
  const release = useMutation({
    mutationFn: async (id: string) => {
      const { data: n, error } = await supabase.rpc("release_breakdown_households", { p_incident: id, p_note: "Mos zaxira transport yo‘q" });
      if (error) throw error;
      return n;
    },
    onSuccess: (n) => {
      toast.success(`${n} ta xonadon qayta rejalashtirishga chiqarildi. “AQILLI REJALASHTIRISH” ularni mos reyslarga taqsimlaydi.`);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const configure = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      const { error } = await supabase.rpc("configure_ai_vehicle_data", {
        p_data: {
          id: editing.id,
          capacity: Number(capacity),
          margin: Number(margin),
          fuel: fuel ? Number(fuel) : null,
          categories: editing.supported_waste,
          inspection: date || null,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Transport sozlamalari saqlandi");
      setEditing(null);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const resolve = useMutation({
    mutationFn: async () => {
      if (!incident) return;
      const { error } = await supabase.rpc("resolve_breakdown", {
        p_incident: incident,
        p_vehicle: replacement,
        p_start: startIso,
        p_end: endIso,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Zaxira transport tasdiqlandi. Xonadonlarga xabar yuborildi.");
      setIncident(null);
      setReplacement("");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const open = (v: FleetVehicle) => {
    setEditing(v);
    setCapacity(v.payload_capacity_kg === null ? "" : String(v.payload_capacity_kg));
    setMargin(String(v.safety_margin_percent));
    setFuel(v.fuel_l_per_100km === null ? "" : String(v.fuel_l_per_100km));
    setDate(v.last_inspection_date ?? "");
  };
  return (
    <div className="space-y-5">
      <h2 className="font-display text-xl font-bold">
        {incidents ? "Transport nosozliklari" : "Transportlar va sig‘im"}
      </h2>
      {!incidents && (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.vehicles.map((v) => (
              <article key={v.id} className="rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <Truck className="size-7 text-primary" />
                  <span className="text-xs font-medium text-status-warn">
                    {v.is_demo ? "DEMO" : ""}
                  </span>
                </div>
                <h3 className="mt-3 font-semibold">{v.display_name}</h3>
                <p className="text-xs text-muted-foreground">
                  {v.plate_number} ·{" "}
                  {v.operational_status === "broken"
                    ? "Nosoz"
                    : v.operational_status === "assigned"
                      ? "Biriktirilgan"
                      : "Bo‘sh"}
                </p>
                <p className="mt-3 text-sm">
                  <strong>{Math.round(v.current_load_kg)} kg</strong> /{" "}
                  {v.payload_capacity_kg ?? "—"} kg · taxminiy yuk
                </p>
                <Progress
                  className="mt-2 h-2"
                  value={
                    v.payload_capacity_kg
                      ? Math.min(100, (v.current_load_kg / v.payload_capacity_kg) * 100)
                      : 0
                  }
                />
                <p className="mt-2 text-xs">
                  {states[capacityState(v.current_load_kg, v.payload_capacity_kg)]} · zaxira{" "}
                  {v.safety_margin_percent}%
                </p>
                <p className="text-xs text-muted-foreground">
                  Qolgan sig‘im:{" "}
                  {usableCapacity(v) === null
                    ? "noma’lum"
                    : `${Math.round(usableCapacity(v) ?? 0)} kg`}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {v.assigned_mahallas.join(" · ") || "Mahalla biriktirilmagan"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Oxirgi ko‘rik: {v.last_inspection_date ?? "kiritilmagan"}
                </p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => open(v)}>
                  <Wrench />
                  Sozlash
                </Button>
              </article>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Yuk qiymatlari taxminiy. Haqiqiy tarozi o‘lchovi ulanmagan. Sig‘imi kiritilmagan eski
            transportlar AI rejalashtirishga qo‘shilmaydi.
          </p>
        </>
      )}
      {incidents && (
        <>
          <div className="divide-y border-y">
            {data.incidents.map((x) => (
              <article key={x.id} className="py-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      <AlertTriangle className="mr-2 inline size-4 text-destructive" />
                      {data.vehicles.find((v) => v.id === x.vehicle_id)?.display_name} ·{" "}
                      {routeNo(x.route_number)}
                    </h3>
                    <p className="mt-1 text-sm">{x.reason}</p>
                    <p className="text-sm text-muted-foreground">
                      {fmtDateTime(x.occurred_at)} ·{" "}
                      {Math.max(0, Math.floor((Date.now() - Date.parse(x.occurred_at)) / 60000))}{" "}
                      daqiqa oldin
                    </p>
                    <p className="text-sm">
                      {x.remaining_households} ta qayd etilmagan uy · taxminiy{" "}
                      {Math.round(x.remaining_kg)} kg {x.is_demo ? "· DEMO" : ""}
                    </p>
                    {x.replacement_vehicle_id && (
                      <p className="text-sm text-primary">
                        Zaxira:{" "}
                        {data.vehicles.find((v) => v.id === x.replacement_vehicle_id)?.display_name}
                      </p>
                    )}
                  </div>
                  {x.status === "pending" ? (
                    <div className="flex flex-col items-stretch gap-2">
                      <Button size="sm" onClick={() => setIncident(x.id)}>
                        Zaxira transport tanlash
                      </Button>
                      <Button size="sm" variant="outline" disabled={release.isPending} onClick={() => release.mutate(x.id)}>
                        Zaxira yo‘q — qayta rejalashtirish
                      </Button>
                    </div>
                  ) : (
                    <span className="text-sm text-primary">
                      {x.status === "repaired" ? "Ta’mirlangan" : x.status === "released" ? "Shoshilinch qayta rejalashtirishga chiqarilgan" : "Qayta biriktirilgan"}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
          {data.incidents.length === 0 && (
            <p className="text-sm text-muted-foreground">Transport nosozligi qayd etilmagan.</p>
          )}
        </>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transport sig‘imi</DialogTitle>
            <DialogDescription>
              {editing?.display_name}. Faol reys mavjud bo‘lsa sozlamalar o‘zgarmaydi.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="vehicle-capacity">Maksimal yuk · kg</Label>
          <Input
            id="vehicle-capacity"
            type="number"
            min="1"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
          <Label htmlFor="vehicle-margin">Xavfsizlik zaxirasi · %</Label>
          <Input
            id="vehicle-margin"
            type="number"
            min="0"
            max="99"
            value={margin}
            onChange={(e) => setMargin(e.target.value)}
          />
          <Label htmlFor="vehicle-fuel">Yoqilg‘i sarfi · l / 100 km (ixtiyoriy)</Label>
          <Input
            id="vehicle-fuel"
            type="number"
            min="0"
            value={fuel}
            onChange={(e) => setFuel(e.target.value)}
          />
          <Label htmlFor="vehicle-inspection">Oxirgi ko‘rik</Label>
          <Input
            id="vehicle-inspection"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Button disabled={configure.isPending || !capacity} onClick={() => configure.mutate()}>
            {configure.isPending ? <Loader2 className="animate-spin" /> : <Check />}Saqlash
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={!!b} onOpenChange={(o) => !o && setIncident(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Zaxira transport</DialogTitle>
            <DialogDescription>
              Qayd etilgan xizmatlar saqlanadi. Faqat qolgan uylar uchun sig‘im va bandlik
              tekshiriladi.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="replacement-start">Yangi boshlanish · Toshkent</Label>
          <Input
            id="replacement-start"
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <Label htmlFor="replacement-end">Yangi tugash · Toshkent</Label>
          <Input
            id="replacement-end"
            type="datetime-local"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
          {choices.length > 0 ? (
            <Select value={replacement} onValueChange={setReplacement}>
              <SelectTrigger aria-label="Zaxira transport">
                <SelectValue placeholder="Mos transport tanlang" />
              </SelectTrigger>
              <SelectContent>
                {choices.map((v) => (
                  <SelectItem value={v.id} key={v.id}>
                    {v.display_name} · qolgan {Math.round(usableCapacity(v) ?? 0)} kg
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p role="status" className="text-sm text-status-warn">
              Mos zaxira yo‘q. Nosozlik qayta rejalashtirish uchun ochiq qoladi. Boshqa vaqtni
              tekshiring.
            </p>
          )}
          <Button
            disabled={
              !replacement ||
              !choices.some((v) => v.id === replacement) ||
              startIso >= endIso ||
              resolve.isPending
            }
            onClick={() => resolve.mutate()}
          >
            {resolve.isPending ? <Loader2 className="animate-spin" /> : <Check />}Qayta
            biriktirishni tasdiqlash
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/format";

export const Route = createFileRoute("/mahallalar")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Mahallalar — OlibKet" },
      { name: "description", content: "Mahallalar ro‘yxati va transportlarni mahallalarga biriktirish." },
      { property: "og:title", content: "Mahallalar — OlibKet" },
      { property: "og:description", content: "Mahallalar va transport biriktiruvlari." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Mahallas />}</AppShell>,
});

type Mahalla = { id: string; name: string; district: string | null; region: string | null; active: boolean; is_demo: boolean };

function Mahallas() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["mahallas"],
    queryFn: async () => {
      const [m, links, vehicles, streets] = await Promise.all([
        supabase.from("mahallas").select("id,name,district,region,active,is_demo").order("name"),
        supabase.from("vehicle_mahallas").select("vehicle_id,mahalla_id"),
        supabase.from("vehicles").select("id,display_name,plate_number,operational_status").order("display_name"),
        supabase.from("streets").select("id,mahalla_id").eq("active", true),
      ]);
      for (const r of [m, links, vehicles, streets]) if (r.error) throw r.error;
      return { mahallas: m.data ?? [], links: links.data ?? [], vehicles: vehicles.data ?? [], streets: streets.data ?? [] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["mahallas"] });
  const [editing, setEditing] = useState<Mahalla | "new" | null>(null);
  if (q.isLoading) return <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />;
  if (q.isError || !q.data) return <p role="alert" className="text-destructive">{errorMessage(q.error)} <Button variant="outline" onClick={() => q.refetch()}>Qayta urinish</Button></p>;
  const { mahallas, links, vehicles, streets } = q.data;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Mahallalar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Mahallalar ro‘yxati va qaysi transport qaysi mahallalarga xizmat ko‘rsatishi. Bitta transport bir nechta mahallaga biriktirilishi mumkin.</p>
      </div>
      <Section title={`Mahallalar — ${mahallas.length}`} action={<Button size="sm" onClick={() => setEditing("new")}>Mahalla qo‘shish</Button>}>
        {editing && <MahallaForm key={editing === "new" ? "new" : editing.id} m={editing === "new" ? null : editing} onDone={() => { setEditing(null); refresh(); }} onCancel={() => setEditing(null)} />}
        {mahallas.length === 0 ? <p className="text-sm text-muted-foreground">Hali mahalla kiritilmagan.</p> : (
          <ul className="divide-y rounded-xl border bg-card">
            {mahallas.map((m) => {
              const served = links.filter((l) => l.mahalla_id === m.id).map((l) => vehicles.find((v) => v.id === l.vehicle_id)?.display_name).filter(Boolean);
              return (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold">{m.name}{m.is_demo ? " · DEMO" : ""}{!m.active ? " · faol emas" : ""}</p>
                    <p className="text-muted-foreground">{[m.district, m.region].filter(Boolean).join(", ") || "Tuman va viloyat kiritilmagan"} · {streets.filter((s) => s.mahalla_id === m.id).length} ta ko‘cha</p>
                    <p className={served.length ? "" : "text-status-warn"}>{served.length ? `Transport: ${served.join(", ")}` : "Transport biriktirilmagan"}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setEditing(m)}>Tahrirlash</Button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      <Section title="Transportlarni mahallalarga biriktirish">
        {vehicles.length === 0 ? <p className="text-sm text-muted-foreground">Transport kiritilmagan.</p> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {vehicles.map((v) => (
              <VehicleAssign key={`${v.id}:${links.filter((l) => l.vehicle_id === v.id).map((l) => l.mahalla_id).sort().join(",")}`} vehicle={v} mahallas={mahallas.filter((m) => m.active)} assigned={links.filter((l) => l.vehicle_id === v.id).map((l) => l.mahalla_id)} onDone={refresh} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function MahallaForm({ m, onDone, onCancel }: { m: Mahalla | null; onDone: () => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: m?.name ?? "", district: m?.district ?? "", region: m?.region ?? "", active: m?.active ?? true });
  const [id] = useState(() => m?.id ?? crypto.randomUUID());
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("save_mahalla", { p_id: id, p_name: f.name, p_district: f.district, p_region: f.region, p_active: f.active });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Mahalla saqlandi"); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <form className="mb-4 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="space-y-1"><Label htmlFor="mh-name">Mahalla nomi</Label><Input id="mh-name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="space-y-1"><Label htmlFor="mh-district">Tuman (ixtiyoriy)</Label><Input id="mh-district" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} /></div>
      <div className="space-y-1"><Label htmlFor="mh-region">Viloyat (ixtiyoriy)</Label><Input id="mh-region" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} /></div>
      <div className="flex items-end gap-3">
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={f.active} onCheckedChange={(c) => setF({ ...f, active: c === true })} /> Faol</label>
        <Button type="submit" disabled={save.isPending || f.name.trim().length < 2}>Saqlash</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Bekor qilish</Button>
      </div>
    </form>
  );
}

function VehicleAssign({ vehicle, mahallas, assigned, onDone }: { vehicle: { id: string; display_name: string; plate_number: string; operational_status: string }; mahallas: Mahalla[]; assigned: string[]; onDone: () => void }) {
  const [picked, setPicked] = useState(assigned);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("set_vehicle_mahallas", { p_vehicle: vehicle.id, p_mahallas: picked });
      if (error) throw error;
    },
    onSuccess: () => { toast.success(`${vehicle.display_name}: biriktiruv saqlandi`); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const changed = picked.length !== assigned.length || picked.some((p) => !assigned.includes(p));
  return (
    <li className="rounded-xl border bg-card p-4">
      <fieldset>
        <legend className="font-semibold">{vehicle.display_name} <span className="font-normal text-muted-foreground">· {vehicle.plate_number}{vehicle.operational_status === "broken" ? " · nosoz" : ""}</span></legend>
        <div className="mt-2 grid gap-1.5">
          {mahallas.length === 0 && <p className="text-sm text-muted-foreground">Faol mahalla yo‘q.</p>}
          {mahallas.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm">
              <Checkbox checked={picked.includes(m.id)} onCheckedChange={(c) => setPicked(c === true ? [...picked, m.id] : picked.filter((x) => x !== m.id))} /> {m.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" disabled={!changed || save.isPending} onClick={() => save.mutate()}>Biriktiruvni saqlash</Button>
        <span className="text-sm text-muted-foreground">{picked.length} ta mahalla tanlangan</span>
      </div>
    </li>
  );
}

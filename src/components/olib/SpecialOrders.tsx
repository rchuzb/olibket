import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage, fmtDateTime, fmtSum } from "@/lib/format";
import { MAX_ORDER_PHOTOS, MAX_PHOTO_BYTES, PHOTO_TYPES, orderNo, specialStatuses, specialSteps, specialWasteTypes } from "@/lib/services";
import { cn } from "@/lib/utils";

export type SpecialOrder = Tables<"special_waste_orders">;
export type SpecialEvent = Tables<"special_waste_order_events">;
const BUCKET = "olibket-files";

/** Runs one checked order action and refreshes every order list. */
export function useOrderAction(done?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; action: string; data?: Record<string, string | number> }) => {
      const { error } = await supabase.rpc("special_order_action", { p_id: v.id, p_action: v.action, p_data: v.data ?? {} });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saqlandi"); qc.invalidateQueries({ queryKey: ["special-orders"] }); done?.(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

export function OrderPhotos({ paths }: { paths: string[] }) {
  const q = useQuery({
    queryKey: ["special-photos", paths],
    enabled: paths.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 900);
      if (error) throw error;
      return data.flatMap((d) => (d.signedUrl ? [d.signedUrl] : []));
    },
  });
  if (paths.length === 0) return <p className="text-sm text-muted-foreground">Rasm biriktirilmagan.</p>;
  if (q.isError) return <p className="text-sm text-destructive">Rasmlarni ochib bo‘lmadi.</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {(q.data ?? []).map((u, i) => (
        <li key={u}><a href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Buyurtma rasmi ${i + 1}`} loading="lazy" width={96} height={96} className="size-24 rounded-lg border object-cover" /></a></li>
      ))}
    </ul>
  );
}

export function OrderTracker({ order, events }: { order: SpecialOrder; events: SpecialEvent[] }) {
  const reached = specialSteps.indexOf(order.status as (typeof specialSteps)[number]);
  const stopped = reached === -1;
  return (
    <div>
      <ol className="grid grid-cols-3 gap-1 text-xs sm:grid-cols-6" aria-label="Buyurtma bosqichlari">
        {specialSteps.map((s, i) => {
          const done = !stopped && i <= reached;
          return (
            <li key={s} className={cn("rounded-md border px-2 py-1.5", done ? "border-primary bg-accent font-medium text-accent-foreground" : "text-muted-foreground")} aria-current={!stopped && i === reached ? "step" : undefined}>
              {done && <Check className="mr-1 inline size-3" />}{specialStatuses[s]}
            </li>
          );
        })}
      </ol>
      {stopped && <p className="mt-2 text-sm font-medium text-destructive">{specialStatuses[order.status] ?? order.status}{order.closing_note ? `: ${order.closing_note}` : ""}</p>}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Buyurtma tarixi — {events.length}</summary>
        <ul className="mt-1 space-y-0.5">
          {events.map((e) => <li key={e.id}>{fmtDateTime(e.created_at)} — {specialStatuses[e.status] ?? e.status}{e.note ? ` (${e.note})` : ""}</li>)}
        </ul>
      </details>
    </div>
  );
}

export function OrderFacts({ o }: { o: SpecialOrder }) {
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      {o.est_weight_kg} kg{o.est_volume_m3 ? ` · ${o.est_volume_m3} m³` : ""} · {o.address} · {o.contact_phone}
      {o.preferred_date ? ` · qulay sana ${o.preferred_date}` : ""} · {fmtDateTime(o.created_at)}
    </p>
  );
}

async function loadOrders(filter: (q: ReturnType<typeof baseQuery>) => ReturnType<typeof baseQuery>) {
  const orders = await filter(baseQuery());
  if (orders.error) throw orders.error;
  const ids = orders.data.map((o) => o.id);
  const events = ids.length ? await supabase.from("special_waste_order_events").select("*").in("order_id", ids).order("created_at") : { data: [] as SpecialEvent[], error: null };
  if (events.error) throw events.error;
  return { orders: orders.data, events: events.data };
}
const baseQuery = () => supabase.from("special_waste_orders").select("*").order("created_at", { ascending: false }).limit(200);

/** Customer side: order construction or bulky waste removal, answer the quote and follow the order. */
export function SpecialOrders({ uid, kind, defaultAddress = "" }: { uid: string; kind: "household" | "business"; defaultAddress?: string }) {
  const q = useQuery({ queryKey: ["special-orders", "mine", uid, kind], queryFn: () => loadOrders((b) => b.eq("requester_user_id", uid).eq("customer_kind", kind)) });
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Qurilish va yirik gabaritli chiqindilar oddiy reysda olinmaydi. Buyurtma bering — dispetcher narx taklif qiladi, siz qabul qilganingizdan keyin mos mashina biriktiriladi.</p>
      <OrderForm uid={uid} kind={kind} defaultAddress={defaultAddress} />
      {q.isLoading && <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />}
      {q.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.data && q.data.orders.length === 0 && <p className="text-sm text-muted-foreground">Hali maxsus buyurtma berilmagan.</p>}
      <ul className="space-y-3">
        {q.data?.orders.map((o) => <CustomerOrder key={o.id} o={o} events={q.data.events.filter((e) => e.order_id === o.id)} />)}
      </ul>
    </div>
  );
}

function OrderForm({ uid, kind, defaultAddress }: { uid: string; kind: "household" | "business"; defaultAddress: string }) {
  const { me } = useMe();
  const qc = useQueryClient();
  const [id, setId] = useState(() => crypto.randomUUID());
  const empty = { waste_type: "construction", description: "", est_weight_kg: "", est_volume_m3: "", address: defaultAddress, contact_phone: "", preferred_date: "" };
  const [f, setF] = useState(empty);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const pick = (list: FileList | null) => {
    const chosen = Array.from(list ?? []);
    const bad = chosen.find((x) => !PHOTO_TYPES.includes(x.type) || x.size > MAX_PHOTO_BYTES);
    if (chosen.length > MAX_ORDER_PHOTOS) setFileError(`Ko‘pi bilan ${MAX_ORDER_PHOTOS} ta rasm tanlang.`);
    else if (bad) setFileError("Faqat JPG, PNG yoki WEBP, har biri 5 MB gacha.");
    else { setFileError(""); setFiles(chosen); return; }
    setFiles([]);
  };
  const submit = useMutation({
    mutationFn: async () => {
      const org = me?.org?.id;
      if (!org) throw new Error("Tashkilot aniqlanmadi");
      const paths: string[] = [];
      for (const [i, file] of files.entries()) {
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = `${org}/special/${uid}/${id}/${i + 1}.${ext}`;
        const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
        // A retry after a partial failure finds the photo already stored.
        if (up.error && !/exists|duplicate/i.test(up.error.message)) throw new Error("Rasmni yuklab bo‘lmadi. Qayta urinib ko‘ring.");
        paths.push(path);
      }
      const { error } = await supabase.rpc("submit_special_order", { p_id: id, p_data: { ...f, customer_kind: kind, photo_paths: paths } });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Buyurtma yuborildi");
      setId(crypto.randomUUID()); setF(empty); setFiles([]);
      qc.invalidateQueries({ queryKey: ["special-orders"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const p = `so-${kind}`;
  return (
    <form className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
      <div className="space-y-1.5"><Label>Chiqindi turi</Label>
        <Select value={f.waste_type} onValueChange={(v) => setF({ ...f, waste_type: v })}><SelectTrigger aria-label="Maxsus chiqindi turi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(specialWasteTypes).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="space-y-1.5"><Label htmlFor={`${p}-kg`}>Taxminiy og‘irlik, kg</Label><Input id={`${p}-kg`} inputMode="decimal" required value={f.est_weight_kg} onChange={(e) => setF({ ...f, est_weight_kg: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`${p}-m3`}>Taxminiy hajm, m³ (ixtiyoriy)</Label><Input id={`${p}-m3`} inputMode="decimal" value={f.est_volume_m3} onChange={(e) => setF({ ...f, est_volume_m3: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`${p}-date`}>Qulay sana (ixtiyoriy)</Label><Input id={`${p}-date`} type="date" value={f.preferred_date} onChange={(e) => setF({ ...f, preferred_date: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`${p}-addr`}>Olib ketish manzili</Label><Input id={`${p}-addr`} required value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`${p}-tel`}>Aloqa telefoni</Label><Input id={`${p}-tel`} type="tel" inputMode="tel" required placeholder="+998 90 000 00 00" value={f.contact_phone} onChange={(e) => setF({ ...f, contact_phone: e.target.value })} /></div>
      <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`${p}-desc`}>Nima olib ketilishi kerak?</Label><Textarea id={`${p}-desc`} rows={2} required maxLength={600} placeholder="Masalan: ta’mirdan qolgan g‘isht va suvoq, 15 qop" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={`${p}-photos`}>Rasmlar (ixtiyoriy, {MAX_ORDER_PHOTOS} tagacha)</Label>
        <Input key={id} id={`${p}-photos`} type="file" multiple accept={PHOTO_TYPES.join(",")} onChange={(e) => pick(e.target.files)} />
        {fileError && <p role="alert" className="text-sm text-destructive">{fileError}</p>}
        {files.length > 0 && <p className="text-sm text-muted-foreground">Tanlandi: {files.length} ta rasm</p>}
      </div>
      <div className="sm:col-span-2"><Button type="submit" disabled={submit.isPending || !(Number(f.est_weight_kg) > 0) || !!fileError}>{submit.isPending && <Loader2 className="animate-spin" />} Buyurtma berish</Button></div>
    </form>
  );
}

function CustomerOrder({ o, events }: { o: SpecialOrder; events: SpecialEvent[] }) {
  const [reason, setReason] = useState("");
  const act = useOrderAction(() => setReason(""));
  const canCancel = ["submitted", "quoted", "accepted", "scheduled"].includes(o.status);
  return (
    <li className="space-y-3 rounded-xl border bg-card p-4">
      <div>
        <p className="font-semibold">{orderNo(o.order_number)}{o.is_demo ? " · DEMO" : ""} — {specialWasteTypes[o.waste_type] ?? o.waste_type}</p>
        <p className="text-sm">{o.description}</p>
        <OrderFacts o={o} />
      </div>
      <OrderPhotos paths={o.photo_paths} />
      <OrderTracker order={o} events={events} />
      {o.quote_uzs !== null && (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p><span className="font-semibold">Narx taklifi: {fmtSum(o.quote_uzs)}</span> (QQSsiz){o.quote_note ? ` — ${o.quote_note}` : ""}</p>
          {o.status === "quoted" && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <Button disabled={act.isPending} onClick={() => act.mutate({ id: o.id, action: "accept" })}>Narxni qabul qilish</Button>
              <div className="min-w-0 flex-1 space-y-1"><Label htmlFor={`dr-${o.id}`}>Rad etish sababi</Label><Input id={`dr-${o.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              <Button variant="outline" disabled={act.isPending || reason.trim().length < 3} onClick={() => act.mutate({ id: o.id, action: "decline", data: { note: reason } })}>Rad etish</Button>
            </div>
          )}
        </div>
      )}
      {o.scheduled_at && ["scheduled", "in_progress"].includes(o.status) && <p className="text-sm">Mashina kelish vaqti: <span className="font-medium">{fmtDateTime(o.scheduled_at)}</span> (reja; jonli kuzatuv ulanmagan).</p>}
      {o.status === "completed" && <p className="text-sm">Olib ketildi: {o.actual_weight_kg} kg · {fmtDateTime(o.completed_at)}</p>}
      {canCancel && o.status !== "quoted" && (
        <form className="flex flex-wrap items-end gap-2 border-t pt-3" onSubmit={(e) => { e.preventDefault(); act.mutate({ id: o.id, action: "cancel", data: { note: reason } }); }}>
          <div className="min-w-0 flex-1 space-y-1"><Label htmlFor={`cc-${o.id}`}>Bekor qilish sababi</Label><Input id={`cc-${o.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <Button type="submit" variant="outline" disabled={act.isPending || reason.trim().length < 3}>Buyurtmani bekor qilish</Button>
        </form>
      )}
    </li>
  );
}

/** Driver side: special orders assigned to this driver. */
export function DriverSpecialOrders({ uid }: { uid: string }) {
  const q = useQuery({ queryKey: ["special-orders", "driver", uid], queryFn: () => loadOrders((b) => b.eq("driver_id", uid).in("status", ["scheduled", "in_progress"])) });
  const [kg, setKg] = useState<Record<string, string>>({});
  const act = useOrderAction();
  if (!q.data || q.data.orders.length === 0) return null;
  return (
    <section className="space-y-3 border-t pt-4">
      <h2 className="font-display text-base font-bold">Maxsus buyurtmalar — {q.data.orders.length}</h2>
      <ul className="space-y-3">
        {q.data.orders.map((o) => (
          <li key={o.id} className="space-y-2 rounded-xl border bg-card p-4">
            <p className="font-semibold">{orderNo(o.order_number)}{o.is_demo ? " · DEMO" : ""} — {specialWasteTypes[o.waste_type] ?? o.waste_type}</p>
            <p className="text-sm">{o.description}</p>
            <p className="text-sm text-muted-foreground">{o.address} · {o.contact_phone} · taxminan {o.est_weight_kg} kg · {fmtDateTime(o.scheduled_at)}</p>
            <OrderPhotos paths={o.photo_paths} />
            {o.status === "scheduled" ? (
              <Button size="lg" disabled={act.isPending} onClick={() => act.mutate({ id: o.id, action: "start" })}>Buyurtmani boshlash</Button>
            ) : (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act.mutate({ id: o.id, action: "complete", data: { actual_weight_kg: kg[o.id] ?? "" } }); }}>
                <div className="space-y-1"><Label htmlFor={`w-${o.id}`}>Olib ketilgan og‘irlik, kg</Label><Input id={`w-${o.id}`} inputMode="decimal" required value={kg[o.id] ?? ""} onChange={(e) => setKg({ ...kg, [o.id]: e.target.value })} /></div>
                <Button type="submit" size="lg" disabled={act.isPending || !(Number(kg[o.id]) > 0)}>Bajarildi</Button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export { loadOrders };

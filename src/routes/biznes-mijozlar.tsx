import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applicationNo, contractStatuses, frequencies, nextContractStatuses, orgTypes, wasteCategories } from "@/lib/business";
import { ContractPdfButton } from "@/components/olib/ContractPdfButton";
import { basisFor, contractReady } from "@/lib/contract";
import { tariffOn } from "@/lib/services";
import { localDay } from "@/lib/operations";
import { useMe } from "@/lib/auth";
import { fmtInt } from "@/lib/format";
import { errorMessage, fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/biznes-mijozlar")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Biznes mijozlar va shartnomalar — OlibKet" },
      { name: "description", content: "Biznes mijozlar va ularning shartnoma arizalarini ko‘rib chiqish." },
      { property: "og:title", content: "Biznes mijozlar — OlibKet" },
      { property: "og:description", content: "Shartnoma arizalarini ko‘rib chiqish." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Clients />}</AppShell>,
});

function Clients() {
  const qc = useQueryClient();
  const { me } = useMe();
  const q = useQuery({
    queryKey: ["business-clients"],
    queryFn: async () => {
      const [accounts, apps, tariffs] = await Promise.all([
        supabase.from("business_accounts").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("contract_applications").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("tariffs").select("category,amount_uzs,effective_from,effective_to,decision_number,decision_date,region"),
      ]);
      if (accounts.error) throw accounts.error;
      if (apps.error) throw apps.error;
      return { accounts: accounts.data, apps: apps.data, tariffs: tariffs.data ?? [] };
    },
  });
  if (q.isLoading) return <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />;
  if (q.isError || !q.data) return <p role="alert" className="text-destructive">{errorMessage(q.error)} <Button variant="outline" onClick={() => q.refetch()}>Qayta urinish</Button></p>;
  const { accounts, apps, tariffs } = q.data;
  const today = localDay(new Date().toISOString());
  const legal = tariffOn(tariffs, "legal_entity_tonne", today);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Biznes mijozlar va shartnomalar</h1>
        <p className="mt-1 text-sm text-muted-foreground">{legal ? `Ma’lumot uchun: yuridik shaxslar tarifi ${fmtInt(legal.amount_uzs)} so‘m/tonna (QQSsiz), ${legal.region}, qaror № ${legal.decision_number}, ${legal.effective_from} dan amalda.` : "Amaldagi yuridik shaxslar tarifi kiritilmagan."} Boshqa hududlarga avtomatik qo‘llanmaydi; tarifni har bir loyiha uchun tasdiqlang. Tariflar — «Boshqa → Tariflar».</p>
      </div>
      <Section title={`Shartnoma arizalari — ${apps.length}`}>
        {apps.length === 0 ? <p className="text-sm text-muted-foreground">Arizalar yo‘q.</p> : (
          <ul className="space-y-3">
            {apps.map((a) => {
              const b = byId.get(a.business_id);
              return (
                <li key={a.id} className="rounded-xl border bg-card p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <p className="min-w-0 font-semibold">{applicationNo(a.application_number)}{a.is_demo ? " · DEMO" : ""} — {b?.name ?? "Mijoz"}</p>
                    <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">{contractStatuses[a.status] ?? a.status}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{wasteCategories[a.waste_category] ?? a.waste_category} · {frequencies[a.frequency] ?? a.frequency} · {a.est_weight_kg} kg · {a.service_address} · {fmtDateTime(a.created_at)}</p>
                  {a.note && <p className="mt-1 text-sm">Mijoz izohi: {a.note}</p>}
                  {a.staff_note && <p className="mt-1 text-sm">Oxirgi izoh: {a.staff_note}</p>}
                  {a.tariff_uzs_per_tonne !== null && <p className="mt-1 text-sm">Tarif: {a.tariff_uzs_per_tonne.toLocaleString("uz-UZ")} so‘m/tonna · {a.start_date} · {a.duration_months} oy</p>}
                  {a.signing_record && <p className="mt-1 text-sm">Imzolash qaydi: {a.signing_record}</p>}
                  {b && contractReady(a) && <div className="mt-2"><ContractPdfButton input={{ provider: { name: me?.org?.name ?? "Xizmat ko‘rsatuvchi", is_demo: !!me?.org?.is_demo }, business: b, application: a, tariffBasis: basisFor(tariffs, a.tariff_uzs_per_tonne), generatedOn: today }} /></div>}
                  <Review key={a.status} id={a.id} status={a.status} defaultTariff={legal?.amount_uzs ?? null} onDone={() => qc.invalidateQueries({ queryKey: ["business-clients"] })} />
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      <Section title={`Biznes mijozlar — ${accounts.length}`}>
        {accounts.length === 0 ? <p className="text-sm text-muted-foreground">Ro‘yxatdan o‘tgan biznes mijoz yo‘q.</p> : (
          <ul className="divide-y rounded-xl border bg-card">
            {accounts.map((b) => (
              <li key={b.id} className="p-4 text-sm">
                <p className="font-semibold">{b.name}{b.is_demo ? " · DEMO" : ""}</p>
                <p className="text-muted-foreground">{orgTypes[b.org_type] ?? b.org_type} · STIR {b.stir} · {b.activity}</p>
                <p className="text-muted-foreground">{b.service_address} · {b.representative}, {b.phone} · {frequencies[b.frequency] ?? b.frequency}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Review({ id, status, onDone, defaultTariff }: { id: string; status: string; onDone: () => void; defaultTariff: number | null }) {
  const options = nextContractStatuses[status] ?? [];
  const [next, setNext] = useState(options[0] ?? "");
  const [note, setNote] = useState("");
  const [tariff, setTariff] = useState(defaultTariff?.toString() ?? "");
  const [start, setStart] = useState("");
  const [months, setMonths] = useState("12");
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("review_contract_application", { p_id: id, p_status: next, p_note: note, p_tariff: Number(tariff) || 0, p_start: start || new Date().toISOString().slice(0, 10), p_months: Number(months) || 0 });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Ariza holati yangilandi"); setNote(""); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (options.length === 0) return status === "needs_fix" ? <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">Mijoz tuzatib qayta yuborishi kutilmoqda.</p> : null;
  const noteLabel = next === "active" ? "Vakolatli imzolash qaydi (hujjat raqami va sanasi)" : next === "needs_fix" || next === "cancelled" ? "Sabab" : "Izoh (ixtiyoriy)";
  return (
    <form className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="space-y-1"><Label>Keyingi holat</Label>
        <Select value={next} onValueChange={setNext}><SelectTrigger aria-label="Keyingi holat"><SelectValue /></SelectTrigger><SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{contractStatuses[o]}</SelectItem>)}</SelectContent></Select>
      </div>
      {next === "draft" && (
        <>
          <div className="space-y-1"><Label htmlFor={`t-${id}`}>Tarif, so‘m/tonna (QQSsiz)</Label><Input id={`t-${id}`} inputMode="decimal" value={tariff} onChange={(e) => setTariff(e.target.value)} required /></div>
          <div className="space-y-1"><Label htmlFor={`s-${id}`}>Boshlanish sanasi</Label><Input id={`s-${id}`} type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></div>
          <div className="space-y-1"><Label htmlFor={`m-${id}`}>Muddat, oy</Label><Input id={`m-${id}`} inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} required /></div>
        </>
      )}
      <div className="space-y-1 sm:col-span-2"><Label htmlFor={`n-${id}`}>{noteLabel}</Label><Input id={`n-${id}`} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="flex items-end"><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />} Saqlash</Button></div>
      {next === "active" && <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">Bu belgi faqat tashqarida amalga oshirilgan vakolatli imzolash qaydidir. Tizim elektron imzo qo‘ymaydi; E-IMZO ulanmagan.</p>}
    </form>
  );
}

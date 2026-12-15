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
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applicationNo, contractStatuses, frequencies, orgTypes, validStir, wasteCategories } from "@/lib/business";
import { errorMessage, fmtDateTime, fmtSum } from "@/lib/format";
import { SpecialOrders } from "@/components/olib/SpecialOrders";
import { ContractPdfButton } from "@/components/olib/ContractPdfButton";
import { basisFor, contractReady, type ContractInput } from "@/lib/contract";
import { tariffOn } from "@/lib/services";
import { localDay } from "@/lib/operations";
import { useMe } from "@/lib/auth";

export const Route = createFileRoute("/biznes")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Biznes kabineti — OlibKet" },
      { name: "description", content: "YATT va MChJ uchun chiqindi olib ketish shartnomasi arizalari." },
      { property: "og:title", content: "Biznes kabineti — OlibKet" },
      { property: "og:description", content: "Tashkilot ma’lumotlari va shartnoma arizalari." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="business">{({ uid }) => <Business uid={uid} />}</AppShell>,
});

type AccountForm = { name: string; org_type: string; stir: string; activity: string; legal_address: string; service_address: string; representative: string; phone: string; email: string; est_volume_m3: string; est_weight_kg: string; frequency: string };
const emptyAccount: AccountForm = { name: "", org_type: "mchj", stir: "", activity: "", legal_address: "", service_address: "", representative: "", phone: "", email: "", est_volume_m3: "", est_weight_kg: "", frequency: "weekly" };

function Business({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["business", uid],
    queryFn: async () => {
      const account = await supabase.from("business_accounts").select("*").eq("owner_user_id", uid).maybeSingle();
      if (account.error) throw account.error;
      const tariffs = await supabase.from("tariffs").select("category,amount_uzs,effective_from,effective_to,decision_number,decision_date,region");
      if (!account.data) return { account: null, applications: [], tariffs: tariffs.data ?? [] };
      const apps = await supabase.from("contract_applications").select("*").eq("business_id", account.data.id).order("created_at", { ascending: false });
      if (apps.error) throw apps.error;
      return { account: account.data, applications: apps.data, tariffs: tariffs.data ?? [] };
    },
  });
  const [editing, setEditing] = useState(false);
  const { me } = useMe();
  if (q.isLoading) return <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />;
  if (q.isError || !q.data) return <p role="alert" className="text-destructive">{errorMessage(q.error)} <Button variant="outline" onClick={() => q.refetch()}>Qayta urinish</Button></p>;
  const { account, applications, tariffs } = q.data;
  const legal = tariffOn(tariffs, "legal_entity_tonne", localDay(new Date().toISOString()));
  const refresh = () => qc.invalidateQueries({ queryKey: ["business", uid] });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Biznes kabineti</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tashkilotingizni ro‘yxatdan o‘tkazing va chiqindi olib ketish shartnomasi uchun ariza yuboring.</p>
      </div>
      {!account || editing ? (
        <Section title={account ? "Tashkilot ma’lumotlarini tahrirlash" : "Tashkilotni ro‘yxatdan o‘tkazish"}>
          <AccountEditor
            initial={account ? { name: account.name, org_type: account.org_type, stir: account.stir, activity: account.activity, legal_address: account.legal_address, service_address: account.service_address, representative: account.representative, phone: account.phone, email: account.email ?? "", est_volume_m3: account.est_volume_m3?.toString() ?? "", est_weight_kg: account.est_weight_kg?.toString() ?? "", frequency: account.frequency } : emptyAccount}
            onSaved={() => { setEditing(false); refresh(); }}
            {...(account ? { onCancel: () => setEditing(false) } : {})}
          />
        </Section>
      ) : (
        <>
          <Section title="Umumiy ma’lumotlar" action={<Button variant="outline" size="sm" onClick={() => setEditing(true)}>Tahrirlash</Button>}>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {([["Tashkilot", `${account.name}${account.is_demo ? " · DEMO" : ""}`], ["Turi", orgTypes[account.org_type] ?? account.org_type], ["STIR", account.stir], ["Faoliyat turi", account.activity], ["Yuridik manzil", account.legal_address], ["Xizmat manzili", account.service_address], ["Mas’ul vakil", account.representative], ["Telefon", account.phone], ["Email", account.email ?? "Kiritilmagan"], ["Taxminiy hajm", account.est_volume_m3 ? `${account.est_volume_m3} m³` : "Kiritilmagan"], ["Taxminiy og‘irlik", account.est_weight_kg ? `${account.est_weight_kg} kg` : "Kiritilmagan"], ["Olib ketish davriyligi", frequencies[account.frequency] ?? account.frequency]] as const).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-medium">{v}</dd></div>
              ))}
            </dl>
          </Section>
          <Section title="Yangi shartnoma arizasi">
            <ApplicationForm defaultAddress={account.service_address} defaultFrequency={account.frequency} onDone={refresh} />
            {legal && <p className="mt-3 text-xs text-muted-foreground">Ma’lumot uchun: yuridik shaxslar tarifi {fmtSum(legal.amount_uzs)} / tonna (QQSsiz), {legal.region}, qaror № {legal.decision_number} ({legal.decision_date}), {legal.effective_from} dan amalda. Shartnomadagi yakuniy tarifni xizmat ko‘rsatuvchi belgilaydi.</p>}
          </Section>
          <Section title={`Shartnoma arizalari — ${applications.length}`}>
            {applications.length === 0 ? <p className="text-sm text-muted-foreground">Hali ariza yuborilmagan.</p> : (
              <ul className="space-y-3">{applications.map((a) => <ApplicationCard key={a.id} a={a} onDone={refresh} pdf={contractReady(a) ? { provider: { name: me?.org?.name ?? "Xizmat ko‘rsatuvchi", is_demo: !!me?.org?.is_demo }, business: account, application: a, tariffBasis: basisFor(tariffs, a.tariff_uzs_per_tonne), generatedOn: localDay(new Date().toISOString()) } : null} />)}</ul>
            )}
          </Section>
          <Section title="Qurilish va yirik chiqindi buyurtmasi">
            <SpecialOrders uid={uid} kind="business" defaultAddress={account.service_address} />
          </Section>
        </>
      )}
    </div>
  );
}

function AccountEditor({ initial, onSaved, onCancel }: { initial: AccountForm; onSaved: () => void; onCancel?: () => void }) {
  const [f, setF] = useState(initial);
  const set = (k: keyof AccountForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = useMutation({
    mutationFn: async () => {
      if (!validStir(f.stir)) throw new Error("STIR 9 ta raqam (yoki JSHSHIR 14 ta raqam) bo‘lishi kerak");
      const { error } = await supabase.rpc("save_business_account", { p_data: f });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Tashkilot ma’lumotlari saqlandi"); onSaved(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const text = (k: keyof AccountForm, label: string, props: { type?: string; inputMode?: "numeric" | "decimal" | "tel" | "email"; required?: boolean } = {}) => (
    <div className="space-y-1.5"><Label htmlFor={`b-${k}`}>{label}</Label><Input id={`b-${k}`} value={f[k]} onChange={set(k)} required={props.required ?? true} {...(props.type ? { type: props.type } : {})} {...(props.inputMode ? { inputMode: props.inputMode } : {})} /></div>
  );
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      {text("name", "Tashkilot nomi")}
      <div className="space-y-1.5"><Label>Tashkilot turi</Label>
        <Select value={f.org_type} onValueChange={(v) => setF({ ...f, org_type: v })}><SelectTrigger aria-label="Tashkilot turi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(orgTypes).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>
      {text("stir", "STIR", { inputMode: "numeric" })}
      {text("activity", "Faoliyat turi")}
      {text("legal_address", "Yuridik manzil")}
      {text("service_address", "Xizmat ko‘rsatiladigan manzil")}
      {text("representative", "Mas’ul vakil")}
      {text("phone", "Telefon", { type: "tel", inputMode: "tel" })}
      {text("email", "Email (ixtiyoriy)", { type: "email", inputMode: "email", required: false })}
      {text("est_volume_m3", "Taxminiy hajm, m³ (ixtiyoriy)", { inputMode: "decimal", required: false })}
      {text("est_weight_kg", "Taxminiy og‘irlik, kg (ixtiyoriy)", { inputMode: "decimal", required: false })}
      <div className="space-y-1.5"><Label>Olib ketish davriyligi</Label>
        <Select value={f.frequency} onValueChange={(v) => setF({ ...f, frequency: v })}><SelectTrigger aria-label="Olib ketish davriyligi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(frequencies).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />} Saqlash</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Bekor qilish</Button>}
      </div>
    </form>
  );
}

function ApplicationForm({ defaultAddress, defaultFrequency, onDone, fix }: { defaultAddress: string; defaultFrequency: string; onDone: () => void; fix?: { id: string; waste_category: string; frequency: string; est_weight_kg: number; service_address: string; note: string | null } }) {
  const [key, setKey] = useState(() => fix?.id ?? crypto.randomUUID());
  const [f, setF] = useState({ waste_category: fix?.waste_category ?? "household_like", frequency: fix?.frequency ?? defaultFrequency, est_weight_kg: fix?.est_weight_kg.toString() ?? "", service_address: fix?.service_address ?? defaultAddress, note: fix?.note ?? "" });
  const submit = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("submit_contract_application", { p_id: key, p_data: f });
      if (error) throw error;
    },
    onSuccess: () => { toast.success(fix ? "Tuzatilgan ariza qayta yuborildi" : "Ariza yuborildi"); if (!fix) { setKey(crypto.randomUUID()); setF({ ...f, est_weight_kg: "", note: "" }); } onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const id = fix ? `fix-${fix.id}` : "new";
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
      <div className="space-y-1.5"><Label>Chiqindi toifasi</Label>
        <Select value={f.waste_category} onValueChange={(v) => setF({ ...f, waste_category: v })}><SelectTrigger aria-label="Chiqindi toifasi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(wasteCategories).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="space-y-1.5"><Label>Olib ketish davriyligi</Label>
        <Select value={f.frequency} onValueChange={(v) => setF({ ...f, frequency: v })}><SelectTrigger aria-label="Ariza davriyligi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(frequencies).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="space-y-1.5"><Label htmlFor={`${id}-kg`}>Bir martalik taxminiy og‘irlik, kg</Label><Input id={`${id}-kg`} inputMode="decimal" required value={f.est_weight_kg} onChange={(e) => setF({ ...f, est_weight_kg: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`${id}-addr`}>Xizmat manzili</Label><Input id={`${id}-addr`} required value={f.service_address} onChange={(e) => setF({ ...f, service_address: e.target.value })} /></div>
      <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`${id}-note`}>Qo‘shimcha izoh (ixtiyoriy)</Label><Textarea id={`${id}-note`} rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
      <div className="sm:col-span-2"><Button type="submit" disabled={submit.isPending || !(Number(f.est_weight_kg) > 0)}>{submit.isPending && <Loader2 className="animate-spin" />} {fix ? "Tuzatib qayta yuborish" : "Ariza yuborish"}</Button></div>
    </form>
  );
}

type Application = { id: string; application_number: number; status: string; waste_category: string; frequency: string; est_weight_kg: number; service_address: string; note: string | null; staff_note: string | null; tariff_uzs_per_tonne: number | null; start_date: string | null; duration_months: number | null; created_at: string; updated_at: string; is_demo: boolean };
function ApplicationCard({ a, onDone, pdf }: { a: Application; onDone: () => void; pdf: ContractInput | null }) {
  const [reason, setReason] = useState("");
  const cancel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("review_contract_application", { p_id: a.id, p_status: "cancelled", p_note: reason, p_tariff: 0, p_start: new Date().toISOString().slice(0, 10), p_months: 1 });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Ariza bekor qilindi"); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const open = !["active", "cancelled"].includes(a.status);
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <p className="font-semibold">{applicationNo(a.application_number)}{a.is_demo ? " · DEMO" : ""} — {wasteCategories[a.waste_category] ?? a.waste_category}</p>
        <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">{contractStatuses[a.status] ?? a.status}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{frequencies[a.frequency] ?? a.frequency} · {a.est_weight_kg} kg · {a.service_address} · {fmtDateTime(a.created_at)}</p>
      {a.staff_note && <p className="mt-2 text-sm"><span className="font-medium">Xizmat ko‘rsatuvchi izohi:</span> {a.staff_note}</p>}
      {a.tariff_uzs_per_tonne !== null && ["draft", "awaiting_signature", "active"].includes(a.status) && (
        <p className="mt-2 text-sm">
          {a.status !== "active" && <strong className="mr-1">SHARTNOMA LOYIHASI.</strong>}
          Tarif: {a.tariff_uzs_per_tonne.toLocaleString("uz-UZ")} so‘m/tonna (QQSsiz){a.start_date ? ` · boshlanishi ${a.start_date}` : ""}{a.duration_months ? ` · ${a.duration_months} oy` : ""}.
          {a.status !== "active" && " Loyiha imzolangan shartnoma emas; yuridik kuchga vakolatli imzolashdan keyin kiradi."}
        </p>
      )}
      {pdf && <div className="mt-3"><ContractPdfButton input={pdf} /></div>}
      {a.status === "needs_fix" && (
        <div className="mt-3 border-t pt-3"><ApplicationForm defaultAddress={a.service_address} defaultFrequency={a.frequency} onDone={onDone} fix={a} /></div>
      )}
      {open && (
        <form className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3" onSubmit={(e) => { e.preventDefault(); cancel.mutate(); }}>
          <div className="min-w-0 flex-1 space-y-1"><Label htmlFor={`c-${a.id}`}>Bekor qilish sababi</Label><Input id={`c-${a.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <Button type="submit" variant="outline" disabled={cancel.isPending || reason.trim().length < 3}>Arizani bekor qilish</Button>
        </form>
      )}
    </li>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe } from "@/lib/auth";
import { errorMessage, fmtSum } from "@/lib/format";
import { localDay } from "@/lib/operations";
import { householdMonthly, tariffCategories, tariffOn, tonnageCost } from "@/lib/services";

export const Route = createFileRoute("/tariflar")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Tariflar — OlibKet" },
      { name: "description", content: "Hududiy tariflar: qaror, kuchga kirish sanasi, birlik va manba hujjati." },
      { property: "og:title", content: "Tariflar — OlibKet" },
      { property: "og:description", content: "Hududiy tariflarni boshqarish va hisoblash." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Tariffs />}</AppShell>,
});

type Tariff = Tables<"tariffs">;
type Form = { region: string; category: string; amount_uzs: string; unit: string; decision_number: string; decision_date: string; effective_from: string; effective_to: string; source_document_name: string; source_note: string };
const blank: Form = { region: "Jizzax viloyati", category: "special_waste_tonne", amount_uzs: "", unit: "so‘m / tonna", decision_number: "", decision_date: "", effective_from: "", effective_to: "", source_document_name: "", source_note: "" };
const BUCKET = "olibket-files";

function Tariffs() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["tariffs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tariffs").select("*").order("category").order("effective_from", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const [editing, setEditing] = useState<Tariff | "new" | null>(null);
  const [persons, setPersons] = useState("4");
  const [kg, setKg] = useState("1000");
  if (q.isLoading) return <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />;
  if (q.isError || !q.data) return <p role="alert" className="text-destructive">{errorMessage(q.error)} <Button variant="outline" onClick={() => q.refetch()}>Qayta urinish</Button></p>;
  const today = localDay(new Date().toISOString());
  const current = (c: string) => tariffOn(q.data, c, today);
  const hh = current("household_person_month"), legal = current("legal_entity_tonne"), delivery = current("sanitation_delivery_tonne"), landfill = current("landfill_tonne");
  const open = async (path: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 120);
    if (error || !data) toast.error("Hujjatni ochib bo‘lmadi"); else window.open(data.signedUrl, "_blank", "noopener");
  };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Tariflar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Barcha miqdorlar QQSsiz. Tariflar hududga xos ma’lumotnoma bo‘lib, tashib yetkazish tarifi sof foyda yoki OlibKet daromadi emas.</p>
      </div>
      <Section title="Tariflar ro‘yxati" action={<Button size="sm" onClick={() => setEditing("new")}>Tarif qo‘shish</Button>}>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[52rem] text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b"><th className="p-3 font-medium">Toifa</th><th className="p-3 font-medium">Miqdor</th><th className="p-3 font-medium">Hudud</th><th className="p-3 font-medium">Qaror</th><th className="p-3 font-medium">Amal qilish muddati</th><th className="p-3 font-medium">Manba hujjati</th><th className="p-3" /></tr></thead>
            <tbody>
              {q.data.map((t) => {
                const active = tariffOn(q.data, t.category, today)?.id === t.id;
                return (
                  <tr key={t.id} className="border-b last:border-0 align-top">
                    <td className="p-3 font-medium">{tariffCategories[t.category] ?? t.category}{t.is_demo ? " · DEMO muhit" : ""}<br /><span className={`text-xs font-normal ${active ? "text-primary" : "text-muted-foreground"}`}>{active ? "Amalda" : t.effective_from > today ? "Hali kuchga kirmagan" : "Amalda emas"}</span></td>
                    <td className="p-3 whitespace-nowrap">{new Intl.NumberFormat("uz-UZ").format(t.amount_uzs)} {t.unit}<br /><span className="text-xs text-muted-foreground">{t.vat_included ? "QQS bilan" : "QQSsiz"}</span></td>
                    <td className="p-3">{t.region}</td>
                    <td className="p-3">№ {t.decision_number}<br /><span className="text-xs text-muted-foreground">{t.decision_date}</span></td>
                    <td className="p-3 whitespace-nowrap">{t.effective_from} dan{t.effective_to ? ` ${t.effective_to} gacha` : ""}</td>
                    <td className="p-3">{t.source_document_name}<br />
                      {t.source_document_path ? <button type="button" className="text-xs text-primary underline" onClick={() => open(t.source_document_path!)}>Hujjat nusxasini ochish</button> : <span className="text-xs text-status-warn">Hujjat nusxasi yuklanmagan</span>}
                      {t.source_note && <p className="mt-1 text-xs text-muted-foreground">{t.source_note}</p>}
                    </td>
                    <td className="p-3"><Button variant="outline" size="sm" onClick={() => setEditing(t)}>Tahrirlash</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
      {editing && (
        <Section title={editing === "new" ? "Yangi tarif" : "Tarifni tahrirlash"}>
          <Editor key={editing === "new" ? "new" : editing.id} tariff={editing === "new" ? null : editing} onDone={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["tariffs"] }); }} onCancel={() => setEditing(null)} />
        </Section>
      )}
      <Section title="Hisoblagich">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border bg-card p-4">
            <Label htmlFor="calc-persons">Xonadondagi kishilar soni</Label>
            <Input id="calc-persons" inputMode="numeric" value={persons} onChange={(e) => setPersons(e.target.value)} />
            <p className="text-sm">{hh && Number(persons) > 0 ? <>Oylik to‘lov: <span className="font-semibold">{fmtSum(householdMonthly(Number(persons), hh.amount_uzs))}</span> ({persons} × {fmtSum(hh.amount_uzs)}, QQSsiz)</> : "Amaldagi aholi tarifi yoki kishilar soni kiritilmagan."}</p>
          </div>
          <div className="space-y-2 rounded-xl border bg-card p-4">
            <Label htmlFor="calc-kg">Chiqindi og‘irligi, kg</Label>
            <Input id="calc-kg" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} />
            {Number(kg) > 0 ? (
              <ul className="text-sm">
                {([["Yuridik shaxs to‘lovi", legal], ["Sanitar tozalash korxonasiga tashib yetkazish", delivery], ["Poligon xizmati", landfill]] as const).map(([label, t]) => (
                  <li key={label}>{label}: <span className="font-semibold">{t ? fmtSum(tonnageCost(Number(kg), t.amount_uzs)) : "tarif kiritilmagan"}</span></li>
                ))}
              </ul>
            ) : <p className="text-sm">Og‘irlikni kiriting.</p>}
            <p className="text-xs text-muted-foreground">QQSsiz, amaldagi tariflar bo‘yicha arifmetik hisob. Hisob-faktura yoki to‘lov emas.</p>
          </div>
        </div>
      </Section>
    </div>
  );
}

function Editor({ tariff, onDone, onCancel }: { tariff: Tariff | null; onDone: () => void; onCancel: () => void }) {
  const { me } = useMe();
  const [f, setF] = useState<Form>(tariff ? { region: tariff.region, category: tariff.category, amount_uzs: String(tariff.amount_uzs), unit: tariff.unit, decision_number: tariff.decision_number, decision_date: tariff.decision_date, effective_from: tariff.effective_from, effective_to: tariff.effective_to ?? "", source_document_name: tariff.source_document_name, source_note: tariff.source_note ?? "" } : blank);
  const [file, setFile] = useState<File | null>(null);
  const [id] = useState(() => tariff?.id ?? crypto.randomUUID());
  const save = useMutation({
    mutationFn: async () => {
      let path = "";
      if (file) {
        const org = me?.org?.id;
        if (!org) throw new Error("Tashkilot aniqlanmadi");
        if (file.size > 5 * 1024 * 1024) throw new Error("Fayl 5 MB dan katta bo‘lmasin");
        const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        path = `${org}/tariffs/${id}-${Date.now()}.${ext}`;
        const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
        if (up.error) throw new Error("Hujjatni yuklab bo‘lmadi. PDF yoki rasm (5 MB gacha) tanlang.");
      }
      const { error } = await supabase.rpc("save_tariff", { p_id: id, p_data: { ...f, source_document_path: path } });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Tarif saqlandi"); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const text = (k: keyof Form, label: string, type = "text", required = true) => (
    <div className="space-y-1.5"><Label htmlFor={`tf-${k}`}>{label}</Label><Input id={`tf-${k}`} type={type} required={required} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
  );
  return (
    <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="space-y-1.5"><Label>Toifa</Label>
        <Select value={f.category} onValueChange={(v) => setF({ ...f, category: v, unit: v === "household_person_month" ? "so‘m / kishi / oy" : "so‘m / tonna" })}><SelectTrigger aria-label="Tarif toifasi"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(tariffCategories).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
      </div>
      {text("amount_uzs", "Miqdor, so‘m (QQSsiz)")}
      {text("unit", "Birlik")}
      {text("region", "Hudud")}
      {text("decision_number", "Qaror raqami")}
      {text("decision_date", "Qaror sanasi", "date")}
      {text("effective_from", "Kuchga kirish sanasi", "date")}
      {text("effective_to", "Tugash sanasi (ixtiyoriy)", "date", false)}
      {text("source_document_name", "Manba hujjati nomi")}
      {text("source_note", "Manba bo‘yicha izoh (ixtiyoriy)", "text", false)}
      <div className="space-y-1.5"><Label htmlFor="tf-file">Hujjat nusxasi (PDF yoki rasm, ixtiyoriy)</Label><Input id="tf-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
      <div className="flex items-end gap-2"><Button type="submit" disabled={save.isPending || !(Number(f.amount_uzs) > 0)}>{save.isPending && <Loader2 className="animate-spin" />} Saqlash</Button><Button type="button" variant="outline" onClick={onCancel}>Bekor qilish</Button></div>
    </form>
  );
}

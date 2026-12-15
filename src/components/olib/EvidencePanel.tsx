import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { CopilotDataset } from "@/lib/copilot";
import { errorMessage } from "@/lib/format";
import { downloadCsv, localDay } from "@/lib/operations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
const labels: Record<string, string> = {
  testing: "Tekshirilmoqda",
  partial: "Qisman tasdiqlandi",
  confirmed: "Tasdiqlandi",
  rejected: "Rad etildi",
};
export function EvidencePanel({ data }: { data: CopilotDataset }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<"interview" | "pilot" | null>(null);
  const [company, setCompany] = useState("");
  const [date, setDate] = useState(() => localDay(new Date().toISOString()));
  const [role, setRole] = useState("");
  const [problems, setProblems] = useState("");
  const [notes, setNotes] = useState("");
  const [willing, setWilling] = useState(false);
  const [conditions, setConditions] = useState("");
  const [district, setDistrict] = useState("");
  const [mahallas, setMahallas] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [driver, setDriver] = useState("");
  const [days, setDays] = useState("");
  const [households, setHouseholds] = useState("");
  const [baseline, setBaseline] = useState("");
  const [target, setTarget] = useState("");
  const [actual, setActual] = useState("");
  const [status, setStatus] = useState("testing");
  const [statusNotes, setStatusNotes] = useState("");
  const records = useQuery({
    queryKey: ["pilot-evidence"],
    queryFn: async () => {
      const [e, p, h] = await Promise.all([
        supabase
          .from("interview_evidence")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("pilot_projects")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.from("hypothesis_validation").select("*").single(),
      ]);
      if (e.error) throw e.error;
      if (p.error) throw p.error;
      if (h.error) throw h.error;
      return { interviews: e.data, pilots: p.data, hypothesis: h.data };
    },
  });
  const reset = () => {
    setForm(null);
    setCompany("");
    setRole("");
    setProblems("");
    setNotes("");
    setWilling(false);
    setConditions("");
  };
  const save = useMutation({
    mutationFn: async () => {
      if (form === "interview") {
        const { error } = await supabase.rpc("save_interview", {
          p_company: company,
          p_date: date,
          p_role: role,
          p_problems: problems,
          p_evidence: notes,
          p_willing: willing,
          p_conditions: conditions,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("save_pilot", {
          p_company: company,
          p_representative: role,
          p_district: district,
          p_mahallas: mahallas,
          p_vehicle: vehicle,
          p_driver: driver,
          p_households: Number(households),
          p_start: date,
          p_days: Number(days),
          p_evidence: notes,
          p_baseline: { trips: baseline ? Number(baseline) : null },
          p_target: { trips: target ? Number(target) : null },
          p_actual: { trips: actual ? Number(actual) : null },
          p_status: "pending",
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Dalil saqlandi");
      reset();
      qc.invalidateQueries({ queryKey: ["pilot-evidence"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const update = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("set_hypothesis_status", {
        p_status: status,
        p_evidence: statusNotes,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Gipoteza holati saqlandi");
      qc.invalidateQueries({ queryKey: ["pilot-evidence"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const summary = () => {
    const r = records.data;
    const body = `OlibKet · nokataX · T011\n\nGipoteza: Chiqindi tashuvchi kompaniya ortiqcha qatnovlarni kamaytirish uchun haydovchilarini OlibKetga ulaydi.\n\nQanday tekshirildi: ${r?.interviews.length ?? 0} ta kiritilgan haqiqiy suhbat.\nRaqamlar: ${r?.interviews.filter((e) => e.pilot_willing).length ?? 0} ta pilot roziligi qayd etilgan; ${r?.pilots.length ?? 0} ta pilot loyihasi.\nNima o‘zgardi: ${r?.hypothesis.evidence_notes ?? "Dalil hali kiritilmagan."}\nHolat: ${labels[r?.hypothesis.status ?? "testing"]}\n\n${r?.interviews.map((e) => `${e.company_name} · ${e.interview_date}\n${e.problems}\nDalil: ${e.evidence_notes}`).join("\n\n") ?? ""}\n\nHisob-kitob taxminlari va natijalari alohida Iqtisodiy tahlil hisobotida. Sintetik namoyish haqiqiy pilotni tasdiqlamaydi.`;
    downloadCsv("olibket-burilish-va-pilot.txt", body);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Burilish va pilot</h2>
          <p className="mt-1 max-w-3xl text-sm">
            Gipoteza: chiqindi tashuvchi kompaniya ortiqcha qatnovlarni kamaytirish uchun
            haydovchilarini OlibKetga ulaydi.
          </p>
        </div>
        <Button variant="outline" onClick={summary}>
          <Download />
          Xulosa
        </Button>
      </div>
      <div className="grid gap-4 border-y py-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Haqiqiy suhbatlar · maqsad 3</p>
          <p className="mt-1 text-2xl font-bold">{records.data?.interviews.length ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Pilotga rozilik · maqsad 1</p>
          <p className="mt-1 text-2xl font-bold">
            {records.data?.interviews.filter((e) => e.pilot_willing).length ?? "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Gipoteza holati</p>
          <p className="mt-1 font-semibold">
            {labels[records.data?.hypothesis.status ?? "testing"]}
          </p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Mijozlardan bildirilgan ma’lumotlar: transportga taxminan 2 mahalla, ko‘chada 70–80 uy,
        o‘rganilgan transport sig‘imi 3 200 kg. Bular umumiy statistika emas. Haqiqiy suhbat
        dalillari quyida alohida kiritiladi.
      </p>
      {records.isError && (
        <p role="alert" className="text-destructive">
          {errorMessage(records.error)}
        </p>
      )}
      <section className="border-t pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Mijoz suhbatlari</h3>
          <Button size="sm" onClick={() => setForm("interview")}>
            <Plus />
            Suhbat qo‘shish
          </Button>
        </div>
        <ul className="mt-2 divide-y">
          {records.data?.interviews.map((e) => (
            <li key={e.id} className="py-3">
              <p className="font-medium">
                {e.company_name} · {e.interview_date}
              </p>
              <p className="text-sm text-muted-foreground">{e.respondent_role}</p>
              <p className="mt-1 text-sm">{e.problems}</p>
              <p className="text-sm">Dalil: {e.evidence_notes}</p>
              <p className="text-xs text-primary">
                {e.pilot_willing ? "Pilotga rozilik bildirilgan" : "Pilot roziligi yo‘q"}{" "}
                {e.pilot_conditions}
              </p>
            </li>
          ))}
        </ul>
        {records.data?.interviews.length === 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            Haqiqiy suhbat hali kiritilmagan. Natijalar avtomatik yaratilmaydi.
          </p>
        )}
      </section>
      <section className="border-t pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Pilot loyihalari</h3>
          <Button size="sm" variant="outline" onClick={() => setForm("pilot")}>
            <Plus />
            Pilot qo‘shish
          </Button>
        </div>
        <ul className="mt-2 divide-y">
          {records.data?.pilots.map((p) => (
            <li key={p.id} className="py-3">
              <p className="font-medium">
                {p.company_name} · {p.district}
              </p>
              <p className="text-sm">
                {p.mahallas} · {p.household_count} uy · {p.duration_days} kun · {p.start_date}
              </p>
              <p className="text-xs text-muted-foreground">
                Tasdiq kutilmoqda · {p.evidence_notes}
              </p>
              <details className="mt-1 text-xs">
                <summary>Ko‘rsatkichlar</summary>
                <p>
                  Bazaviy: {JSON.stringify(p.baseline_metrics)} · Maqsad:{" "}
                  {JSON.stringify(p.target_metrics)} · Haqiqiy: {JSON.stringify(p.actual_metrics)}
                </p>
              </details>
            </li>
          ))}
        </ul>
        {records.data?.pilots.length === 0 && (
          <p className="mt-2 text-sm text-muted-foreground">Hali pilot kelishuvi qayd etilmagan.</p>
        )}
      </section>
      <section className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">Gipoteza bo‘yicha qaror</h3>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-64" aria-label="Gipoteza holati">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(labels).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Label htmlFor="hypothesis-notes">Dalil va nima o‘zgardi</Label>
        <Textarea
          id="hypothesis-notes"
          value={statusNotes}
          onChange={(e) => setStatusNotes(e.target.value)}
        />
        <Button
          disabled={statusNotes.trim().length < 10 || update.isPending}
          onClick={() => update.mutate()}
        >
          Qarorni saqlash
        </Button>
      </section>
      <Dialog open={!!form} onOpenChange={(o) => !o && reset()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {form === "interview" ? "Haqiqiy mijoz suhbati" : "Pilot loyihasi"}
            </DialogTitle>
            <DialogDescription>
              Faqat haqiqiy ma’lumotlar va inson kiritgan dalilni saqlang.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="evidence-company">Kompaniya nomi</Label>
          <Input
            id="evidence-company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
          <Label htmlFor="evidence-date">
            {form === "interview" ? "Suhbat sanasi" : "Pilot boshlanishi"}
          </Label>
          <Input
            id="evidence-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Label htmlFor="evidence-role">
            {form === "interview" ? "Respondent lavozimi" : "Mas’ul vakil"}
          </Label>
          <Input id="evidence-role" value={role} onChange={(e) => setRole(e.target.value)} />
          {form === "interview" ? (
            <>
              <Label htmlFor="evidence-problems">Bildirilgan muammolar</Label>
              <Textarea
                id="evidence-problems"
                value={problems}
                onChange={(e) => setProblems(e.target.value)}
              />
              <label className="flex gap-2 text-sm">
                <Checkbox checked={willing} onCheckedChange={(c) => setWilling(c === true)} />
                Pilotga rozilik bildirilgan
              </label>
              <Label htmlFor="evidence-conditions">Pilot shartlari</Label>
              <Textarea
                id="evidence-conditions"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
              />
            </>
          ) : (
            <>
              <Label htmlFor="pilot-district">Tuman</Label>
              <Input
                id="pilot-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
              <Label htmlFor="pilot-mahallas">Mahallalar va tanlangan ko‘chalar</Label>
              <Input
                id="pilot-mahallas"
                value={mahallas}
                onChange={(e) => setMahallas(e.target.value)}
              />
              <Select value={vehicle} onValueChange={setVehicle}>
                <SelectTrigger aria-label="Pilot transporti">
                  <SelectValue placeholder="Transport" />
                </SelectTrigger>
                <SelectContent>
                  {data.vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={driver} onValueChange={setDriver}>
                <SelectTrigger aria-label="Pilot haydovchisi">
                  <SelectValue placeholder="Haydovchi" />
                </SelectTrigger>
                <SelectContent>
                  {data.drivers.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="pilot-houses">Uylar soni</Label>
                  <Input
                    id="pilot-houses"
                    type="number"
                    min="1"
                    value={households}
                    onChange={(e) => setHouseholds(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="pilot-days">Davomiylik · kun</Label>
                  <Input
                    id="pilot-days"
                    type="number"
                    min="1"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                  />
                </div>
              </div>
              {[
                ["Bazaviy qatnovlar", baseline, setBaseline],
                ["Maqsad qatnovlari", target, setTarget],
                ["Haqiqiy qatnovlar", actual, setActual],
              ].map(([label, val, setter]) => (
                <div key={String(label)}>
                  <Label>{String(label)}</Label>
                  <Input
                    type="number"
                    min="0"
                    aria-label={String(label)}
                    value={String(val)}
                    onChange={(e) => {
                      if (typeof setter === "function") setter(e.target.value);
                    }}
                  />
                </div>
              ))}
            </>
          )}
          <Label htmlFor="evidence-notes">Dalil izohi</Label>
          <Textarea id="evidence-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button
            disabled={
              save.isPending ||
              company.trim().length < 2 ||
              role.trim().length < 2 ||
              notes.trim().length < 5
            }
            onClick={() => save.mutate()}
          >
            {save.isPending && <Loader2 className="animate-spin" />}Saqlash
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

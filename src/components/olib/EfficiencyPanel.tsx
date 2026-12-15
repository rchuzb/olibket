import { useEffect, useState } from "react";
import type { RepeatSeed } from "./RepeatVisits";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  efficiency,
  efficiencySchema,
  emptyEfficiency,
  type EfficiencyInputs,
} from "@/lib/copilot";
import { downloadCsv, localDay } from "@/lib/operations";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
export const efficiencyFields: { key: keyof EfficiencyInputs; label: string }[] = [
  { key: "baselineTrips", label: "Bazaviy qatnovlar" },
  { key: "comparisonTrips", label: "Taklif / haqiqiy qatnovlar" },
  { key: "baselineKm", label: "Bazaviy masofa · km" },
  { key: "comparisonKm", label: "Taklif / haqiqiy masofa · km" },
  { key: "fuelPer100Km", label: "Yoqilg‘i · l / 100 km" },
  { key: "fuelPrice", label: "Yoqilg‘i narxi · so‘m / l" },
  { key: "costPerKm", label: "Ekspluatatsiya · so‘m / km" },
  { key: "driverHours", label: "Haydovchi ish vaqti · soat" },
  { key: "weightKg", label: "Yig‘ilgan chiqindi · kg" },
  { key: "households", label: "Xizmat ko‘rsatilgan uylar" },
];
export function EfficiencyPanel({ seed = null }: { seed?: RepeatSeed | null }) {
  const qc = useQueryClient();
  const [inputs, setInputs] = useState<EfficiencyInputs>(emptyEfficiency);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => localDay(new Date().toISOString()));
  const [basis, setBasis] = useState("forecast");
  // Recorded repeat visits: all of them against the necessary ones, so the difference is the avoidable part.
  useEffect(() => {
    if (!seed) return;
    setTitle(seed.title);
    setDate(seed.date);
    setBasis("measured");
    setInputs((x) => ({ ...x, baselineTrips: seed.baselineTrips, comparisonTrips: seed.comparisonTrips, baselineKm: seed.baselineKm, comparisonKm: seed.comparisonKm }));
  }, [seed]);
  const reports = useQuery({
    queryKey: ["efficiency"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("efficiency_reports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
  const result = efficiency(inputs);
  const save = useMutation({
    mutationFn: async () => {
      const valid = efficiencySchema.parse(inputs);
      const { error } = await supabase.rpc("save_efficiency_report", {
        p_title: title,
        p_date: date,
        p_basis: basis,
        p_inputs: valid,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Hisobot saqlandi");
      qc.invalidateQueries({ queryKey: ["efficiency"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const value = (n: number | null, suffix = "") =>
    n === null
      ? "Ma’lumot yetarli emas"
      : `${new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 2 }).format(n)}${suffix}`;
  const metrics = [
    ["Qatnovlar farqi", result.savedTrips, ""],
    ["Masofa farqi", result.savedKm, " km"],
    ["Yoqilg‘i farqi", result.savedFuel, " l"],
    ["Yoqilg‘i tejam / qo‘shimcha xarajat", result.fuelSavings, " so‘m"],
    ["Qatnov kamayishi", result.reductionPercent, " %"],
    ["Bir uyga ekspluatatsiya xarajati", result.costPerHousehold, " so‘m"],
    ["Bir tonnaga ekspluatatsiya xarajati", result.costPerTonne, " so‘m"],
  ] as const;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Iqtisodiy samaradorlik</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Barcha masofalarga aylanma yo‘llar, poligon va qaytish qatnovlarini kiriting. Manfiy
          natija — qo‘shimcha xarajat.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="report-title">Hisobot nomi</Label>
          <Input id="report-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="report-date">Sana</Label>
          <Input
            id="report-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div>
          <Label>Ma’lumot asosi</Label>
          <Select value={basis} onValueChange={setBasis}>
            <SelectTrigger aria-label="Hisobot asosi">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="forecast">Prognoz / taxmin</SelectItem>
              <SelectItem value="measured">Haqiqiy o‘lchov</SelectItem>
              <SelectItem value="demo">DEMO</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {efficiencyFields.map((f) => (
          <div key={f.key}>
            <Label htmlFor={`eff-${f.key}`} className="text-xs">
              {f.label}
            </Label>
            <Input
              id={`eff-${f.key}`}
              type="number"
              min="0"
              step="any"
              value={inputs[f.key] ?? ""}
              onChange={(e) =>
                setInputs((x) => ({
                  ...x,
                  [f.key]: e.target.value === "" ? null : Number(e.target.value),
                }))
              }
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 border-y py-5 lg:grid-cols-4">
        {metrics.map(([label, n, suffix]) => (
          <div key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p
              className={`mt-1 font-display text-lg font-bold ${n !== null && n < 0 ? "text-destructive" : ""}`}
            >
              {value(n, suffix)}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={save.isPending || title.trim().length < 3 || !date}
          onClick={() => save.mutate()}
        >
          {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}Hisobotni saqlash
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            downloadCsv(
              "olibket-samaradorlik.csv",
              "\uFEFFKo‘rsatkich,Qiymat\r\n" +
                metrics.map(([l, n, s]) => `"${l}","${value(n, s)}"`).join("\r\n"),
            )
          }
        >
          <Download />
          Yuklab olish
        </Button>
      </div>
      <section className="border-t pt-4">
        <h3 className="font-semibold">Saqlangan hisob-kitoblar</h3>
        {reports.isError && (
          <p className="text-sm text-destructive">{errorMessage(reports.error)}</p>
        )}
        {reports.isLoading && <Loader2 className="animate-spin" />}
        <ul className="mt-2 divide-y">
          {reports.data?.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-medium">{r.title}</p>
                <p className="text-xs text-muted-foreground">
                  {r.period_date} ·{" "}
                  {r.basis === "demo"
                    ? "DEMO"
                    : r.basis === "measured"
                      ? "Haqiqiy o‘lchov"
                      : "Prognoz"}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setInputs(efficiencySchema.parse(r.inputs));
                  setTitle(r.title);
                  setDate(r.period_date);
                  setBasis(r.basis);
                }}
              >
                Ochish
              </Button>
            </li>
          ))}
        </ul>
        {reports.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Hali hisob-kitob saqlanmagan.</p>
        )}
      </section>
    </div>
  );
}

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { CopilotDataset } from "@/lib/copilot";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCopilotRefresh } from "./useCopilot";
export function EstimationSettings({ data }: { data: CopilotDataset }) {
  const [s, setS] = useState(data.settings);
  const refresh = useCopilotRefresh();
  const fields = [
    ["one_bag_min", "1 qop · eng kam kg"],
    ["one_bag_max", "1 qop · eng ko‘p kg"],
    ["two_three_min", "2–3 qop · eng kam kg"],
    ["two_three_max", "2–3 qop · eng ko‘p kg"],
    ["more_min", "Ko‘p chiqindi · eng kam kg"],
    ["more_max", "Ko‘p chiqindi · eng ko‘p kg"],
    ["unrequested_household_kg", "So‘rovsiz uy · taxminiy kg"],
  ] as const;
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("save_estimation_settings", {
        p_one_min: s.one_bag_min,
        p_one_max: s.one_bag_max,
        p_two_min: s.two_three_min,
        p_two_max: s.two_three_max,
        p_more_min: s.more_min,
        p_more_max: s.more_max,
        p_other: s.unrequested_household_kg,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Taxminlar saqlandi");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-bold">Chiqindi og‘irligi taxminlari</h2>
      <p className="text-sm text-muted-foreground">
        Boshlang‘ich qiymatlar — sozlanadigan taxmin, o‘lchangan statistika emas. Qoplar bir xil
        vaznda emas. Pilot tarozi o‘lchovlari bilan kalibrlang. So‘rovsiz uylar ham majburiy
        xizmatga kiritiladi.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(([key, label]) => (
          <div key={key}>
            <Label htmlFor={key}>{label}</Label>
            <Input
              id={key}
              type="number"
              min="0"
              value={s[key]}
              onChange={(e) => setS((x) => ({ ...x, [key]: Number(e.target.value) }))}
            />
          </div>
        ))}
      </div>
      <Button disabled={save.isPending} onClick={() => save.mutate()}>
        Taxminlarni saqlash
      </Button>
    </section>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";

export const Route = createFileRoute("/hisobotlar")({
  head: () => ({
    meta: [
      { title: "Hisobotlar — OlibKet" },
      { name: "description", content: "Aniq ta’riflangan operatsion hisobotlar." },
      { property: "og:title", content: "Hisobotlar — OlibKet" },
      { property: "og:description", content: "Operatsion hisobotlar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Reports />}</AppShell>,
});

const rows: { k: string; label: string; def: string }[] = [
  { k: "requests_opened", label: "Ochilgan so‘rovlar", def: "Davr ichida xonadonlar yuborgan “Chiqindi bor” signallari." },
  { k: "attempts", label: "Olib ketish urinishlari", def: "Haydovchi qayd etgan barcha natijalar (har qanday natija)." },
  { k: "driver_collected", label: "Haydovchi qayd etgan olib ketishlar", def: "Haydovchi “Olib ketildi” deb belgilagan yozuvlar. Xonadon tasdig‘i emas." },
  { k: "household_confirmed", label: "Xonadon tasdiqlagan olib ketishlar", def: "Xonadon a’zosi aniq “Ha, olib ketildi” deb javob bergan yozuvlar." },
  { k: "pending", label: "Tasdiq kutilmoqda", def: "72 soat hali o‘tmagan, javobsiz yozuvlar." },
  { k: "no_response", label: "Tasdiqsiz / javobsiz", def: "72 soat ichida javob berilmagan — tasdiqlangan hisoblanmaydi." },
  { k: "disputed", label: "E’tiroz bildirilgan", def: "Davr ichida ochilgan e’tirozlar." },
  { k: "disputes_resolved", label: "Hal qilingan e’tirozlar", def: "Dispetcher izoh bilan yopgan e’tirozlar." },
  { k: "collected_on_time", label: "Va’da qilingan oynada olib ketilgan", def: "Haydovchi yozuvi rejalashtirilgan vaqt oralig‘ida bo‘lgan holatlar." },
];

function Reports() {
  const [days, setDays] = useState(7);
  const q = useQuery({
    queryKey: ["report", days],
    queryFn: async () => {
      const to = new Date();
      const from = new Date(to.getTime() - days * 86_400_000);
      const { data, error } = await supabase.rpc("operational_report", { p_from: from.toISOString(), p_to: to.toISOString() });
      if (error) throw error;
      return data as Record<string, number>;
    },
  });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-2xl font-extrabold">Operatsion hisobotlar</h1>
        {[1, 7, 30].map((d) => <Button key={d} variant={d === days ? "default" : "outline"} size="sm" onClick={() => setDays(d)}>{d} kun</Button>)}
      </div>
      {q.isLoading && <Loader2 className="size-6 animate-spin" />}
      {q.isError && <p className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.data && (
        <div className="grid gap-3 md:grid-cols-3">
          {rows.map((r) => (
            <div key={r.k} className="rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
              <p className="font-display text-3xl font-extrabold">{q.data[r.k] ?? 0}</p>
              <p className="font-semibold">{r.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{r.def}</p>
            </div>
          ))}
        </div>
      )}
      <Section title="Yoqilg‘i, masofa va pul tejash">
        <p className="text-sm text-muted-foreground">Hisoblash uchun ma’lumot yetarli emas. Taqqoslash uchun oldingi davr ma’lumotlari mavjud emas.</p>
      </Section>
    </div>
  );
}

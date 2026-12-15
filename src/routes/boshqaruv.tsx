import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage, fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/boshqaruv")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Boshqaruv — OlibKet" },
      { name: "description", content: "Tashkilot muhiti, ma’lumotlar hajmi va ulanishlar holati." },
      { property: "og:title", content: "Boshqaruv — OlibKet" },
      { property: "og:description", content: "Tashkilot muhitini boshqarish." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="dispatcher" wide>{() => <Admin />}</AppShell>,
});

const tables = [
  ["streets", "Ko‘chalar"],
  ["households", "Xonadonlar"],
  ["vehicles", "Transportlar"],
  ["routes", "Reyslar"],
  ["waste_requests", "So‘rovlar"],
  ["service_tickets", "Murojaatlar"],
] as const;

function Admin() {
  const q = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => {
      const [org, ...counts] = await Promise.all([
        supabase.from("organizations").select("*").single(),
        ...tables.map(([t]) => supabase.from(t).select("id", { count: "exact", head: true })),
      ]);
      if (org.error) throw org.error;
      const failed = counts.find((c) => c.error);
      if (failed?.error) throw failed.error;
      return { org: org.data, counts: counts.map((c) => c.count ?? 0) };
    },
  });
  if (q.isLoading) return <Loader2 className="animate-spin" aria-label="Yuklanmoqda" />;
  if (q.isError || !q.data) return <p role="alert" className="text-destructive">{errorMessage(q.error)} <Button variant="outline" onClick={() => q.refetch()}>Qayta urinish</Button></p>;
  const { org, counts } = q.data;
  const point = (lat: number | null, lng: number | null) => (lat === null || lng === null ? "Kiritilmagan" : `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Boshqaruv</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {org.name}{org.is_demo ? " · DEMO muhiti" : ""}. Bu yerda faqat shu tashkilotning yozuvlari ko‘rinadi.
        </p>
      </div>
      {org.is_demo && org.expires_at && (
        <p className="rounded-lg bg-status-warn-soft p-3 text-sm text-status-warn">
          Bu alohida sun’iy muhit {fmtDateTime(org.expires_at)} gacha ishlaydi, so‘ng barcha yozuvlari bilan o‘chiriladi. Haqiqiy mijozlar, shartnomalar, to‘lovlar va tashqi xabarnomalar bu muhitga ulanmagan.
        </p>
      )}
      <Section title="Ma’lumotlar hajmi">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {tables.map(([t, label], i) => (
            <div key={t} className="rounded-lg border bg-card p-4">
              <dd className="font-display text-2xl font-extrabold">{counts[i] ?? 0}</dd>
              <dt className="text-sm text-muted-foreground">{label}</dt>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Baza va poligon joylashuvi">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg border bg-card p-4"><dt className="font-semibold">Avtobaza (depo)</dt><dd className="text-muted-foreground">{point(org.depot_latitude, org.depot_longitude)}</dd></div>
          <div className="rounded-lg border bg-card p-4"><dt className="font-semibold">{org.disposal_name ?? "Chiqindi poligoni"}</dt><dd className="text-muted-foreground">{point(org.disposal_latitude, org.disposal_longitude)}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">Masofa hisob-kitoblari shu nuqtalar orasidagi to‘g‘ri chiziq bo‘yicha taxmin. Yo‘l tarmog‘i xizmati ulanmagan.</p>
      </Section>
      <Section title="Boshqaruv bo‘limlari">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/sozlamalar">Ko‘chalar, xonadonlar va transport</Link></Button>
          <Button asChild variant="outline"><Link to="/ai-dispetcher" search={{ view: "fleet" }}>Transport sig‘imi</Link></Button>
          <Button asChild variant="outline"><Link to="/ai-dispetcher" search={{ view: "estimates" }}>Og‘irlik taxminlari</Link></Button>
          <Button asChild variant="outline"><Link to="/hisobotlar">Hisobotlar</Link></Button>
          <Button asChild variant="outline"><Link to="/tariflar">Tariflar</Link></Button>
          <Button asChild variant="outline"><Link to="/mahallalar">Mahallalar va transport biriktiruvi</Link></Button>
          <Button asChild variant="outline"><Link to="/maxsus-buyurtmalar">Maxsus chiqindi buyurtmalari</Link></Button>
        </div>
      </Section>
      <Section title="Tashqi ulanishlar">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {["Telegram xabarnomalari", "SMS xabarnomalari", "Onlayn to‘lov tizimi", "E-IMZO elektron imzo", "Yo‘l tarmog‘i bo‘yicha marshrut (OSRM)"].map((n) => (
            <li key={n} className="flex items-center justify-between rounded-lg border bg-card px-4 py-3"><span>{n}</span><span className="text-muted-foreground">Ulanmagan</span></li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

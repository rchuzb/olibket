import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bot,
  ClipboardCheck,
  FlaskConical,
  Loader2,
  RefreshCw,
  Settings2,
  Truck,
  Wrench,
  ChartNoAxesCombined,
} from "lucide-react";
import { AppShell } from "@/components/olib/AppShell";
import { CopilotPlanner } from "@/components/olib/CopilotPlanner";
import { FleetOperations } from "@/components/olib/FleetOperations";
import { EfficiencyPanel } from "@/components/olib/EfficiencyPanel";
import { EvidencePanel } from "@/components/olib/EvidencePanel";
import { CopilotChat } from "@/components/olib/CopilotChat";
import { EstimationSettings } from "@/components/olib/EstimationSettings";
import { useCopilot } from "@/components/olib/useCopilot";
import { useRealtimeInvalidate } from "@/components/olib/realtime";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/format";
import { useWebMCP } from "use-webmcp-tool";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";
export const Route = createFileRoute("/ai-dispetcher")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>) => ({
    view: typeof s["view"] === "string" ? s["view"] : "planner",
  }),
  head: () => ({
    meta: [
      { title: "OlibKet AI dispetcher — sig‘im va reyslar" },
      {
        name: "description",
        content:
          "Inson nazoratidagi AI Copilot: sig‘imga mos reyslar, transport nosozliklari, iqtisodiy hisob-kitob va pilot dalillari.",
      },
      { property: "og:title", content: "OlibKet AI dispetcher" },
      {
        property: "og:description",
        content: "Chiqindi marshrutlari, transport yuklamasi va xizmat xarajatlarini boshqarish.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AppShell role="dispatcher" wide>
      {() => <ControlCenter />}
    </AppShell>
  ),
});
function ControlCenter() {
  const q = useCopilot();
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  useRealtimeInvalidate(
    ["vehicles", "routes", "waste_requests", "collection_events"],
    [["copilot"]],
    true,
  );
  const data = q.data;
  useWebMCP({
    name: "read_dispatcher_screen",
    description: "Read the four summary figures currently shown on the AI dispatcher screen, without changing data or the selected view.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    execute: () => runWebMCPTool("read_dispatcher_screen", () => {
      if (q.isLoading) return "Ma’lumotlar yuklanmoqda.";
      if (q.isError || !data) throw new Error("Ma’lumotlarni o‘qib bo‘lmadi. Qayta urinib ko‘ring.");
      return `Faol reyslar: ${data.routes.length}; nosoz transportlar: ${data.vehicles.filter(v => v.operational_status === "broken").length}; xizmat kutilayotgan uylar: ${data.routes.reduce((n, r) => n + r.remaining_households, 0)}; tasdiq kutilayotgan tavsiyalar: ${data.recommendations.filter(a => a.status === "draft").length}. Real va DEMO yozuvlar birga. GPS va yo‘l masofasi tasdiqlanmagan.`;
    }),
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-5">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
            <Bot className="size-5" />
            OlibKet 2.0 <span className="rounded border px-2 py-0.5 text-xs">COPILOT</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold">AI dispetcher</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reyslar. Transport sig‘imi. Aniq qarorlar. · Asia/Tashkent
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Ma’lumotlarni yangilash"
            title="Yangilash"
            disabled={q.isFetching}
            onClick={() => q.refetch()}
          >
            <RefreshCw className={q.isFetching ? "animate-spin" : ""} />
          </Button>
          <Button variant="outline" asChild>
            <Link to="/dispetcher">Umumiy boshqaruv</Link>
          </Button>
        </div>
      </div>
      {q.isLoading ? (
        <div className="grid h-60 place-items-center">
          <Loader2 className="size-6 animate-spin" aria-label="Yuklanmoqda" />
        </div>
      ) : q.isError ? (
        <div role="alert" className="space-y-2">
          <p className="text-destructive">{errorMessage(q.error)}</p>
          <Button onClick={() => q.refetch()}>Qayta urinish</Button>
        </div>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-2 gap-4 border-b pb-5 lg:grid-cols-4">
              {[
                ["Faol reyslar", data.routes.length],
                [
                  "Nosoz transportlar",
                  data.vehicles.filter((v) => v.operational_status === "broken").length,
                ],
                [
                  "Xizmat kutilayotgan uylar",
                  data.routes.reduce((n, r) => n + r.remaining_households, 0),
                ],
                [
                  "Tasdiq kutilayotgan tavsiyalar",
                  data.recommendations.filter((a) => a.status === "draft").length,
                ],
              ].map(([label, n]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 font-display text-3xl font-bold">{n}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-status-warn">
              Ko‘rsatkichlar real va DEMO yozuvlarni o‘z ichiga oladi. Rejalashtirishda ularni
              alohida tanlang. GPS va yo‘l masofasi tasdiqlanmagan.
            </p>
            <Tabs value={view} onValueChange={(view) => navigate({ search: { view } })}>
              <div className="overflow-x-auto">
                <TabsList className="h-auto min-w-max gap-1 bg-transparent p-0">
                  {(
                    [
                      ["planner", "Rejalashtirish", ClipboardCheck],
                      ["fleet", "Transportlar", Truck],
                      ["incidents", "Nosozliklar", Wrench],
                      ["analytics", "Iqtisodiy tahlil", ChartNoAxesCombined],
                      ["evidence", "Burilish va pilot", FlaskConical],
                      ["assistant", "AI yordamchi", Bot],
                      ["settings", "Taxminlar", Settings2],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <TabsTrigger
                      key={String(key)}
                      value={String(key)}
                      className="gap-2 rounded-md px-3 py-2"
                    >
                      {typeof Icon !== "string" && <Icon className="size-4" />}
                      {String(label)}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              <TabsContent value="planner" className="mt-5">
                <CopilotPlanner data={data} />
              </TabsContent>
              <TabsContent value="fleet" className="mt-5">
                <FleetOperations data={data} />
              </TabsContent>
              <TabsContent value="incidents" className="mt-5">
                <FleetOperations data={data} incidents />
              </TabsContent>
              <TabsContent value="analytics" className="mt-5">
                <EfficiencyPanel />
              </TabsContent>
              <TabsContent value="evidence" className="mt-5">
                <EvidencePanel data={data} />
              </TabsContent>
              <TabsContent value="assistant" className="mt-5">
                <CopilotChat />
              </TabsContent>
              <TabsContent value="settings" className="mt-5">
                <EstimationSettings data={data} />
              </TabsContent>
            </Tabs>
          </>
        )
      )}
    </div>
  );
}

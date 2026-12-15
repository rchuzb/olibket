import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/olib/AppShell";
import { useNotifications } from "@/components/olib/NotificationBell";
import { Button } from "@/components/ui/button";
import { errorMessage, fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/bildirishnomalar")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Bildirishnomalar — OlibKet" },
      { name: "description", content: "Chiqindi olib ketish bo‘yicha xabarlaringiz." },
      { property: "og:title", content: "Bildirishnomalar — OlibKet" },
      { property: "og:description", content: "Chiqindi olib ketish bo‘yicha xabarlaringiz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="household">{({ uid }) => <Notifications uid={uid} />}</AppShell>,
});

function Notifications({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const q = useNotifications(uid);
  const [err, setErr] = useState<string | null>(null);
  const unread = (q.data ?? []).filter((n) => !n.read_at);
  const markAll = async () => {
    const { error } = await supabase.rpc("mark_notifications_read", { p_ids: unread.map((n) => n.id) });
    if (error) { setErr(errorMessage(error)); return; }
    setErr(null); qc.invalidateQueries({ queryKey: ["notifications", uid] });
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h1 className="flex items-center gap-2 font-display text-xl font-extrabold"><Bell className="size-5" /> Bildirishnomalar</h1>
        {unread.length > 0 && <Button variant="outline" size="sm" onClick={markAll}>Hammasi o‘qildi</Button>}
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {q.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.data?.length === 0 && <p className="text-muted-foreground">Hozircha xabar yo‘q.</p>}
      <ul className="divide-y rounded-xl border bg-card">
        {q.data?.map((n) => (
          <li key={n.id} className={`p-4 ${n.read_at ? "" : "bg-accent/40"}`}>
            <p className="font-semibold">{n.title}</p>
            <p className="text-sm">{n.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">{fmtDateTime(n.created_at)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

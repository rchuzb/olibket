import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, FlaskConical, Loader2, Receipt, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage, fmtDateTime, fmtSum } from "@/lib/format";

export const Route = createFileRoute("/hisob")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Hisob va to‘lovlar (DEMO) — OlibKet" },
      { name: "description", content: "Namoyish uchun sintetik hisob. Haqiqiy pul yechilmaydi." },
      { property: "og:title", content: "Hisob va to‘lovlar (DEMO) — OlibKet" },
      { property: "og:description", content: "Namoyish uchun sintetik hisob." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell role="household">{({ householdIds }) => householdIds[0] ? <Billing hid={householdIds[0]} /> : null}</AppShell>,
});

function Billing({ hid }: { hid: string }) {
  const qc = useQueryClient();
  const key = ["billing", hid];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const a = await supabase.from("demo_billing_accounts").select("*").eq("household_id", hid).single();
      if (a.error) throw a.error;
      const t = await supabase.from("demo_payment_transactions").select("*").eq("account_id", a.data.id).order("created_at", { ascending: false });
      if (t.error) throw t.error;
      return { account: a.data, tx: t.data ?? [] };
    },
  });
  const [amount, setAmount] = useState("18000");
  const [fail, setFail] = useState(false);
  const [payKey, setPayKey] = useState(() => crypto.randomUUID());
  const [receipt, setReceipt] = useState<string | null>(null);

  const pay = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("demo_pay", { p_household: hid, p_amount: Number(amount), p_fail: fail, p_key: payKey });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (id) => { setReceipt(id); setPayKey(crypto.randomUUID()); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const r = q.data?.tx.find((t) => t.id === receipt);
  const amt = Number(amount);

  return (
    <div className="space-y-5">
      <div role="alert" className="flex items-start gap-3 rounded-xl border-2 border-dashed border-status-warn bg-status-warn-soft p-4 text-status-warn">
        <FlaskConical className="mt-0.5 size-5 shrink-0" />
        <p className="font-semibold">DEMO: haqiqiy qarzdorlik emas. Haqiqiy pul yechilmaydi.</p>
      </div>
      <p className="text-sm text-muted-foreground">Rasmiy billing tizimiga ulanmagan.</p>
      <h1 className="font-display text-2xl font-extrabold">Hisob va to‘lovlar</h1>
      {q.isLoading && <Loader2 className="size-6 animate-spin text-muted-foreground" />}
      {q.isError && <p className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.data && (
        <>
          <Section title="Sinov hisobi">
            <p className="text-sm text-muted-foreground">Hisob raqami (sintetik): <strong className="text-foreground">{q.data.account.account_number}</strong></p>
            <p className="mt-2 font-display text-3xl font-extrabold">{q.data.account.balance_uzs<0?`Sinov qarzdorligi: ${fmtSum(Math.abs(q.data.account.balance_uzs))}`:q.data.account.balance_uzs>0?`Sinov avans qoldig‘i: ${fmtSum(q.data.account.balance_uzs)}`:"Sinov hisobida qarzdorlik yo‘q."}</p>
            <p className="text-xs text-muted-foreground">Sintetik balans — rasmiy hisob-kitob tizimiga ulanmagan.</p>
          </Section>
          <Section title="Sinov to‘lovi">
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if(!pay.isPending&&Number.isInteger(amt)&&amt>0&&amt<=1000000)pay.mutate(); }}>
              <div className="space-y-1.5">
                <Label htmlFor="amt">Summa (so‘m)</Label>
                <Input id="amt" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
              </div>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={fail} onCheckedChange={setFail} /> Muvaffaqiyatsiz to‘lovni ko‘rsatish (simulyatsiya)
              </label>
              <p className="text-xs text-muted-foreground">Karta raqami yoki CVV so‘ralmaydi. Haqiqiy to‘lov tizimi ulanmagan.</p>
              <p className="text-xs text-muted-foreground">Qarzdorlikdan ortiq summa sinov avans qoldig‘iga qo‘shiladi.</p>
              {pay.isError&&<p role="alert" className="text-destructive">{errorMessage(pay.error)}</p>}
              <Button type="submit" size="lg" disabled={pay.isPending || !(amt > 0 && amt <= 1_000_000)}>
                {pay.isPending && <Loader2 className="animate-spin" />} Sinov to‘lovi
              </Button>
            </form>
          </Section>
          <Section title="Sinov tranzaksiyalari">
            {q.data.tx.length === 0 && <p className="text-sm text-muted-foreground">Hali tranzaksiya yo‘q</p>}
            <ul className="divide-y">
              {q.data.tx.map((t) => (
                <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{t.receipt_number}</p>
                    <p className="text-xs text-muted-foreground">{fmtDateTime(t.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">{fmtSum(t.amount_uzs)}</p>
                    <p className={`flex items-center justify-end gap-1 text-xs ${t.status === "success" ? "text-status-green" : "text-destructive"}`}>
                      {t.status === "success" ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                      {t.status === "success" ? "Sinov: qabul qilindi" : "Sinov: rad etildi"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
      <Dialog open={!!r} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Receipt className="size-5" /> Demo kvitansiya</DialogTitle>
            <DialogDescription>Haqiqiy pul o‘tkazilmadi. Bu faqat namoyish, rasmiy kvitansiya emas.</DialogDescription>
          </DialogHeader>
          {r && (
            <div className="space-y-1 text-sm">
              <p>Raqam: <strong>{r.receipt_number}</strong></p>
              <p>Summa: <strong>{fmtSum(r.amount_uzs)}</strong></p>
              <p>Vaqt: {fmtDateTime(r.created_at)}</p>
              <p className={r.status === "success" ? "text-status-green" : "text-destructive"}>
                {r.status === "success" ? "Sinov to‘lovi qabul qilindi — demo balans yangilandi." : (r.failure_reason ?? "Rad etildi") + " — balans o‘zgarmadi."}
              </p>
              <p className="flex items-center gap-1 pt-2 text-xs text-status-warn"><AlertTriangle className="size-3.5" /> DEMO: haqiqiy qarzdorlik emas.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

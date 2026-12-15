import { RepeatVisits, type RepeatSeed } from "@/components/olib/RepeatVisits";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Loader2,Download } from "lucide-react";

import { AppShell, Section } from "@/components/olib/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select,SelectTrigger,SelectValue,SelectContent,SelectItem } from "@/components/ui/select";
import { useOperationalDataset,OperationalTable } from "@/components/olib/ExecutionPanel";
import { EfficiencyPanel } from "@/components/olib/EfficiencyPanel";
import { ticketStatuses } from "@/components/olib/ServiceTickets";
import { localDay,filterRows,filterTickets,filterRequests,reportMetrics,rowsCsv,ticketsCsv,requestsCsv,downloadCsv,type ReportFilters } from "@/lib/operations";
import { errorMessage,fmtWindow,fmtDateTime,outcomeLabel,responseLabel } from "@/lib/format";

export const Route = createFileRoute("/hisobotlar")({
  staticData: { sitemap: false },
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
  const today=localDay(new Date().toISOString());const [seed,setSeed]=useState<RepeatSeed|null>(null);
  const [filters,setFilters]=useState<ReportFilters>({from:localDay(new Date(Date.now()-7*86400000).toISOString()),to:today,street:'all',driver:'all',route:'all',outcome:'all',confirmation:'all',complaint:'all',data:'all'});
  const q=useOperationalDataset();const dataset=q.data??{rows:[],tickets:[]};
  const filtered=filterRows(dataset,filters);const tickets=filterTickets(dataset,filters);const requests=filterRequests(dataset,filters);const metrics={...reportMetrics(filtered,tickets),requests_opened:requests.length};
  const choices=(key:'street'|'driver'|'route')=>Array.from(new Map<string,string>([...dataset.rows.map(r=>key==='street'?[r.street_id,r.street]:key==='driver'?[r.driver_id,r.driver??'Haydovchi']:[r.route_id,`${r.route_id.slice(0,8)} · ${fmtWindow(r.planned_start_at,r.planned_end_at)}`]) as [string,string][],...(key==='street'?(dataset.requests??[]).map(r=>[r.street_id,r.street??r.street_id] as [string,string]):[])]).entries());
  const selectors=[{key:'street',label:'Ko‘cha',options:choices('street')},{key:'driver',label:'Haydovchi',options:choices('driver')},{key:'route',label:'Reys',options:choices('route')},{key:'outcome',label:'Haydovchi natijasi',options:Object.entries(outcomeLabel)},{key:'confirmation',label:'Xonadon javobi',options:Object.entries(responseLabel)},{key:'complaint',label:'Murojaat holati',options:[...Object.entries(ticketStatuses),['none','Murojaatsiz']]},{key:'data',label:'Ma’lumot turi',options:[['demo','Faqat DEMO'],['real','Faqat haqiqiy']]}] as {key:keyof ReportFilters;label:string;options:[string,string][]}[];
  const badDates=filters.to<filters.from;
  return <div className="space-y-5"><div className="flex flex-wrap items-center gap-2"><h1 className="mr-auto font-display text-2xl font-extrabold">Operatsion hisobotlar</h1><Button variant="outline" disabled={q.isLoading||q.isError||badDates} onClick={()=>downloadCsv(`olibket-${filters.from}-${filters.to}.csv`,rowsCsv(filtered,tickets))}><Download/> CSV eksport</Button></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div><Label htmlFor="report-from">Boshlanish sanasi</Label><Input id="report-from" type="date" value={filters.from} onChange={e=>setFilters({...filters,from:e.target.value})}/></div><div><Label htmlFor="report-to">Tugash sanasi</Label><Input id="report-to" type="date" value={filters.to} onChange={e=>setFilters({...filters,to:e.target.value})}/></div>{selectors.map(s=><div key={s.key}><Label>{s.label}</Label><Select value={filters[s.key]} onValueChange={v=>setFilters({...filters,[s.key]:v})}><SelectTrigger aria-label={s.label}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Barchasi</SelectItem>{s.options.map(([v,l])=><SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>)}</div>
    <p className="text-xs text-muted-foreground">Asia/Tashkent. Natijalar haydovchi yozuvi sanasi bo‘yicha, qaydsiz topshiriqlar reja sanasi bo‘yicha; murojaatlar yuborilgan sana bo‘yicha. Ko‘rsatkichlar ustma-ust tushishi mumkin.</p>
    {badDates&&<p role="alert" className="text-destructive">Tugash sanasi boshlanishdan oldin bo‘lmasin.</p>}{q.isLoading&&<Loader2 className="animate-spin"/>}{q.isError&&<p role="alert" className="text-destructive">{errorMessage(q.error)} <Button onClick={()=>q.refetch()}>Qayta urinish</Button></p>}
    {!badDates&&q.data&&<><div className="grid gap-3 md:grid-cols-3">{rows.map(r=><div key={r.k} className="rounded-lg border bg-card p-4"><p className="font-display text-3xl font-extrabold">{metrics[r.k as keyof typeof metrics]??0}</p><p className="font-semibold">{r.label}</p><p className="mt-1 text-xs text-muted-foreground">{r.k==='disputed'?'Xonadon e’tiroz bildirgan yig‘ish yozuvlari.':r.def}</p></div>)}</div><Section title={`Filtrlangan natijalar — ${filtered.length} reys-xonadon yozuvi`}><OperationalTable rows={filtered} tickets={tickets}/></Section><Section title={`Filtrlangan murojaatlar — ${tickets.length}`}><ul className="divide-y">{tickets.map(t=><li key={t.id} className="py-2 text-sm">OK-{String(t.ticket_number).padStart(6,'0')} · {ticketStatuses[t.status]} · {fmtDateTime(t.created_at)}{t.is_demo?' · DEMO':''}</li>)}</ul></Section></>}
    {!badDates&&q.data&&<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>downloadCsv('olibket-murojaatlar.csv',ticketsCsv(tickets))}><Download/> Murojaatlar CSV</Button><Button variant="outline" onClick={()=>downloadCsv('olibket-sorovlar.csv',requestsCsv(requests))}><Download/> So‘rovlar CSV ({requests.length})</Button></div>}
    <Section title="Takroriy qatnovlar tahlili"><RepeatVisits from={filters.from} to={filters.to} onUse={(x)=>{setSeed(x);document.getElementById("iqtisod")?.scrollIntoView({behavior:"smooth"});}}/></Section>
    <div id="iqtisod"/>
    <Section title="Qatnov, masofa va yoqilg‘i taqqoslashi"><p className="mb-4 text-sm text-muted-foreground">Qatnov, masofa va yoqilg‘i taqqoslashlari siz kiritgan qiymatlardan hisoblanadi. Qiymat kiritilmagan ko‘rsatkichlar bo‘sh qoladi; taxmin, o‘lchov va DEMO alohida belgilanadi.</p><EfficiencyPanel seed={seed}/></Section>
  </div>;
}

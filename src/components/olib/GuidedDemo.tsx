import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Play, ArrowLeft, ArrowRight, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { recommend } from "@/lib/demand";
const steps = [
  {label:"Signal",target:"signal",action:"Namuna A ko‘chasidagi 7-xonadon “Chiqindi bor” signalini yuboradi.",simulation:"Simulyatsiya: A ko‘chasi talabi 6/10 dan 7/10 ga o‘tdi.",role:"Xonadon"},
  {label:"Tavsiya",target:"demand",action:"Dispetcher avval B ko‘chasidagi o‘tgan va’dani, so‘ng A talabini ko‘radi.",simulation:"Simulyatsiya: B birinchi, A chegaraga yetgan, C yaqin qo‘shimcha.",role:"Dispetcher"},
  {label:"Reys",target:"routes",action:"Dispetcher ko‘chalar tartibi, haydovchi, mashina va vaqtni tasdiqlaydi.",simulation:"Simulyatsiya: A va C uchun reys tasdiqlandi.",role:"Dispetcher"},
  {label:"Xabarnoma",target:"notifications",action:"Xonadon va haydovchi tasdiqlangan jadval xabarini ochadi.",simulation:"Simulyatsiya: barcha bog‘langan xonadonlarga jadval xabari ko‘rsatildi.",role:"Xonadon / haydovchi"},
  {label:"Olib ketish",target:"driver",action:"Haydovchi reysni boshlaydi va 7-uy natijasini qayd etadi.",simulation:"Simulyatsiya: haydovchi “Olib ketildi” deb belgiladi; tasdiq kutilmoqda.",role:"Haydovchi"},
  {label:"Tasdiq",target:"confirmation",action:"Xonadon “Ha, olib ketildi” deb alohida tasdiqlaydi.",simulation:"Simulyatsiya: xonadonning aniq tasdig‘i yozuvdan alohida ko‘rsatildi.",role:"Xonadon"},
  {label:"Hisobot",target:"execution",action:"Dispetcher haydovchi yozuvi va aholi tasdig‘ini alohida solishtiradi.",simulation:"Simulyatsiya: 1 haydovchi yozuvi va 1 xonadon tasdig‘i.",role:"Dispetcher"},
];
export function GuidedDemo() {
  const [open,setOpen]=useState(false); const [step,setStep]=useState(0); const [mode,setMode]=useState<'real'|'explained'>('real');
  const {uid}=useMe();
  const q=useQuery({queryKey:['guided-demo',uid],enabled:open&&mode==='real'&&!!uid,refetchInterval:5000,queryFn:async()=>{
    const [d,r,n,e]=await Promise.all([supabase.rpc('street_demand'),supabase.from('routes').select('id,status'),supabase.from('notifications').select('id').eq('type','schedule'),supabase.from('collection_events').select('id,household_response')]);
    for(const x of [d,r,n,e])if(x.error)throw x.error;
    return {d:d.data??[],r:r.data??[],n:n.data??[],e:e.data??[]};
  }});
  const current=steps[step]??steps[0];
  useEffect(()=>{if(!open||mode!=='real'||!current)return;const node=document.querySelector(`[data-demo="${current.target}"]`);node?.classList.add('demo-highlight');node?.scrollIntoView({behavior:'smooth',block:'center'});return()=>node?.classList.remove('demo-highlight');},[open,step,mode,current]);
  if(!open)return <Button variant="outline" onClick={()=>setOpen(true)}><Play/> Bosqichma-bosqich namoyish</Button>;
  const a=q.data?.d.find(s=>s.name==='Namuna A ko‘chasi');
  const observations=[a?`A ko‘chasi: ${a.demand_households}/${a.active_households}.`:'Ko‘cha ma’lumoti yo‘q.',`${q.data?.d.filter(d=>recommend(d).recommended).length??0} ko‘cha tavsiyasi.`,`${q.data?.r.length??0} ruxsat etilgan reys.`,`${q.data?.n.length??0} sizga ko‘rinadigan jadval xabari.`,`${q.data?.e.length??0} sizga ko‘rinadigan haydovchi yozuvi.`,`${q.data?.e.filter(e=>e.household_response==='confirmed').length??0} aniq xonadon tasdig‘i.`,`${q.data?.e.filter(e=>e.household_response==='pending').length??0} tasdiq kutilmoqda.`];
  return <aside className="space-y-3 border-y border-primary/40 bg-accent/40 p-4" aria-label="Bosqichma-bosqich namoyish">
    <div className="flex flex-wrap gap-2"><Button size="sm" variant={mode==='real'?'default':'outline'} onClick={()=>setMode('real')}>Haqiqiy ish jarayoni</Button><Button size="sm" variant={mode==='explained'?'default':'outline'} onClick={()=>setMode('explained')}>Izohli demo</Button><Button size="sm" variant="ghost" className="ml-auto" onClick={()=>setOpen(false)}><X/> Namoyishdan chiqish</Button></div>
    <ol className="flex flex-wrap gap-2">{steps.map((s,i)=><li key={s.label}><Button size="sm" variant={i===step?'default':'ghost'} aria-current={i===step?'step':undefined} onClick={()=>setStep(i)}>{i+1}. {s.label}</Button></li>)}</ol>
    <p className="text-sm font-semibold">{current?.role}: {current?.action}</p>
    <p role="status" className="text-sm">{mode==='explained'?current?.simulation:!uid?'Natijani ko‘rish uchun o‘z rolingiz bilan kiring.':q.isError?'Natijani yuklab bo‘lmadi.':q.isLoading?'Natija yuklanmoqda…':`Kuzatilgan natija: ${observations[step]}`}</p>
    <p className="text-xs text-muted-foreground">{mode==='explained'?'Izohli demo sintetik: bu alohida rollar orasidagi haqiqiy amallarning isboti emas. Hech qanday yozuv o‘zgarmaydi.':'Alohida brauzer profillari yoki alohida brauzerlardan foydalaning. Bir maxfiy seansdagi oynalar bir hisobni ulashishi mumkin. Natijalar faqat hisobingizga ruxsat etilgan yozuvlardan olinadi.'}</p>
    <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={step===0} onClick={()=>setStep(step-1)}><ArrowLeft/> Oldingi</Button><Button size="sm" disabled={step===6} onClick={()=>setStep(step+1)}>Keyingi <ArrowRight/></Button><Button size="sm" variant="link" asChild><Link to="/yoriqnoma">To‘liq yo‘riqnoma</Link></Button></div>
  </aside>;
}

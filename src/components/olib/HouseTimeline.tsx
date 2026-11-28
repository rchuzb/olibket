import type { Tables } from '@/integrations/supabase/types';
import { fmtDateTime,outcomeLabel,responseLabel } from '@/lib/format';
import { Section } from './AppShell';
type HistoryRoute=Tables<'routes'>;
export function HouseTimeline({requests,events,routes}:{requests:Tables<'waste_requests'>[];events:Tables<'collection_events'>[];routes:HistoryRoute[]}){
 const current=requests.find(r=>r.status!=='closed')??requests[0];
 if(!current)return <Section title="Xizmat bosqichlari"><p className="text-sm text-muted-foreground">Hali signal yuborilmagan.</p></Section>;
 const relevant=events.filter(e=>e.waste_request_id===current.id); const route=routes.find(r=>r.id===current.assigned_route_id)??routes.find(r=>relevant.some(e=>e.route_id===r.id));
 const rows:{label:string;at:string|null}[]=[{label:'Signal yuborildi',at:current.created_at},{label:route?'So‘rov reysga biriktirildi':'Hali reysga biriktirilmagan',at:route?(route.created_at>current.created_at?route.created_at:current.created_at):null},{label:'Haydovchi yo‘lga chiqdi',at:route?.actual_started_at??null}];
 relevant.forEach(e=>{rows.push({label:`${outcomeLabel[e.driver_outcome]} — haydovchi qayd etdi${e.driver_note?`: ${e.driver_note}`:''}`,at:e.driver_recorded_at});if(e.household_responded_at)rows.push({label:e.household_response==='confirmed'?'Siz tasdiqladingiz':responseLabel[e.household_response]??'Javob yozildi',at:e.household_responded_at});else rows.push({label:responseLabel[e.household_response]??'Javob kutilmoqda',at:null});});
 if(!relevant.length)rows.push({label:'Olib ketish — haydovchi yozuvi',at:null},{label:'Sizning tasdig‘ingiz',at:null});
 return <Section title="Joriy so‘rov bosqichlari"><p className="mb-1 text-xs text-muted-foreground">Faqat shu so‘rovga bog‘langan reys va yozuvlar ko‘rsatiladi. Oldingi xizmatlar pastdagi tarixda.</p><p className="mb-3 text-xs text-muted-foreground">{current.status==='closed'?'So‘nggi so‘rov':'Joriy so‘rov'} · {fmtDateTime(current.created_at)}</p>{route?.status==='delayed'&&<p className="mb-3 text-sm text-status-warn">Yig‘ish kechikmoqda: {route.delay_reason}</p>}<ol className="border-l border-primary/30 pl-4">{rows.map((r,i)=><li key={i} className="relative pb-3"><span className={`absolute -left-[21px] top-1 size-2 rounded-full ${r.at?'bg-primary':'bg-muted-foreground'}`}/><p className="text-sm font-medium">{r.label}</p><p className="text-xs text-muted-foreground">{r.at?fmtDateTime(r.at):'Kutilmoqda'}</p></li>)}</ol></Section>;
}

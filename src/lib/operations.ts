import { fmtDateTime,outcomeLabel,responseLabel } from './format';
export type OperationalRow = {route_number?:number|null;vehicle?:string|null;vehicle_status?:string|null;actual_started_at?:string|null;actual_completed_at?:string|null;open_dispute?:boolean;household_id:string;house_number:string;street_id:string;street:string;route_id:string;driver_id:string;driver:string|null;planned_start_at:string;planned_end_at:string;route_status:string;delay_reason:string|null;is_demo:boolean;event_id:string|null;driver_outcome:string|null;household_response:string|null;driver_recorded_at:string|null;household_responded_at:string|null;driver_note:string|null};
export type TicketRow={street_id?:string;street?:string;house_number?:string;description?:string;latest_update?:string|null;resolution_note?:string|null;resolved_at?:string|null;id:string;ticket_number:number;household_id:string;route_id:string|null;status:string;created_at:string;is_demo:boolean};
export type RequestRow={id:string;household_id:string;street_id:string;street?:string;house_number?:string;status?:string;estimated_amount?:string;route_id:string|null;driver_id:string|null;created_at:string;is_demo:boolean};
export type OperationalDataset={rows:OperationalRow[];tickets:TicketRow[];requests?:RequestRow[]};
export type ReportFilters={from:string;to:string;street:string;driver:string;route:string;outcome:string;confirmation:string;complaint:string;data:string};
export function localDay(iso:string):string{return new Date(new Date(iso).getTime()+5*3600000).toISOString().slice(0,10);}
export function filterRows(data:OperationalDataset,f:ReportFilters):OperationalRow[]{
 return data.rows.filter(r=>{
  const date=localDay(r.driver_recorded_at??r.planned_start_at);
  const tickets=data.tickets.filter(t=>t.household_id===r.household_id&&(t.route_id===r.route_id||t.route_id===null));
  return date>=f.from&&date<=f.to&&(f.street==='all'||r.street_id===f.street)&&(f.driver==='all'||r.driver_id===f.driver)&&(f.route==='all'||r.route_id===f.route)&&(f.outcome==='all'||r.driver_outcome===f.outcome)&&(f.confirmation==='all'||r.household_response===f.confirmation)&&(f.complaint==='all'||(f.complaint==='none'?tickets.length===0:tickets.some(t=>t.status===f.complaint)))&&(f.data==='all'||r.is_demo===(f.data==='demo'));
 });
}
export function filterTickets(data:OperationalDataset,f:ReportFilters):TicketRow[]{
 const rows=filterRows(data,{...f,from:'0001-01-01',to:'9999-12-31'});
 return data.tickets.filter(t=>{const date=localDay(t.created_at);const associated=rows.some(r=>r.household_id===t.household_id&&(t.route_id===null||r.route_id===t.route_id));return date>=f.from&&date<=f.to&&(f.data==='all'||t.is_demo===(f.data==='demo'))&&(f.complaint==='all'||t.status===f.complaint)&&(associated||((f.street==='all'||t.street_id===f.street)&&f.driver==='all'&&f.route==='all'&&f.outcome==='all'&&f.confirmation==='all'));});
}

export function filterRequests(data:OperationalDataset,f:ReportFilters):RequestRow[]{
 const allowed=filterRows(data,{...f,from:'0001-01-01',to:'9999-12-31'});
 return (data.requests??[]).filter(r=>{const date=localDay(r.created_at);return date>=f.from&&date<=f.to&&(f.street==='all'||r.street_id===f.street)&&(f.driver==='all'||r.driver_id===f.driver)&&(f.route==='all'||r.route_id===f.route)&&(f.data==='all'||r.is_demo===(f.data==='demo'))&&((f.outcome==='all'&&f.confirmation==='all'&&f.complaint==='all')||allowed.some(x=>x.household_id===r.household_id&&x.route_id===r.route_id));});
}
export function reportMetrics(rows:OperationalRow[],tickets:TicketRow[]){
 const events=rows.filter(r=>r.event_id!==null);
 return {scheduled:new Set(rows.map(r=>r.household_id)).size,attempts:events.length,driver_collected:events.filter(r=>r.driver_outcome==='collected').length,household_confirmed:events.filter(r=>r.household_response==='confirmed').length,pending:events.filter(r=>r.household_response==='pending').length,no_response:events.filter(r=>r.household_response==='no_response').length,disputed:events.filter(r=>r.household_response==='disputed').length,disputes_resolved:tickets.filter(t=>t.status==='resolved').length,collected_on_time:events.filter(r=>r.driver_outcome==='collected'&&r.driver_recorded_at!==null&&Date.parse(r.driver_recorded_at)>=Date.parse(r.planned_start_at)&&Date.parse(r.driver_recorded_at)<=Date.parse(r.planned_end_at)).length};
}
export function csvCell(value:unknown):string{let s=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/u.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export function rowsCsv(rows:OperationalRow[],tickets:TicketRow[]):string{
 const head=['Ko‘cha','Uy','Reys','Haydovchi','Reja boshlanishi (Asia/Tashkent)','Reja tugashi (Asia/Tashkent)','Haydovchi natijasi','Xonadon javobi','Haydovchi vaqti (Asia/Tashkent)','Xonadon javob vaqti (Asia/Tashkent)','Izoh','Ochiq murojaatlar','Ma’lumot turi'];
 const records=rows.map(r=>[r.street,r.house_number,r.route_id,r.driver??'Haydovchi',fmtDateTime(r.planned_start_at),fmtDateTime(r.planned_end_at),outcomeLabel[r.driver_outcome??'']??'—',responseLabel[r.household_response??'']??'—',fmtDateTime(r.driver_recorded_at),fmtDateTime(r.household_responded_at),r.driver_note,tickets.filter(t=>t.household_id===r.household_id&&t.status!=='resolved'&&(t.route_id===null||t.route_id===r.route_id)).length,r.is_demo?'DEMO':'Haqiqiy']);
 return '\uFEFF'+[head,...records].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export function downloadCsv(name:string,csv:string){const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
export function ticketsCsv(tickets:TicketRow[]):string{return '\uFEFF'+[['Murojaat','Ko‘cha','Uy','Reys','Holat','Yuborilgan (Asia/Tashkent)','Izoh','So‘nggi yangilik','Yechim','Ma’lumot turi'],...tickets.map(t=>['OK-'+String(t.ticket_number).padStart(6,'0'),t.street,t.house_number,t.route_id,t.status,fmtDateTime(t.created_at),t.description,t.latest_update,t.resolution_note,t.is_demo?'DEMO':'Haqiqiy'])].map(row=>row.map(csvCell).join(',')).join('\r\n');}
export function requestsCsv(requests:RequestRow[]):string{return '\uFEFF'+[['So‘rov','Ko‘cha','Uy','Reys','Holat','Miqdor','Yuborilgan (Asia/Tashkent)','Ma’lumot turi'],...requests.map(r=>[r.id,r.street,r.house_number,r.route_id,r.status,r.estimated_amount,fmtDateTime(r.created_at),r.is_demo?'DEMO':'Haqiqiy'])].map(row=>row.map(csvCell).join(',')).join('\r\n');}

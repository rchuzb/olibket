import Papa from 'papaparse';
export type ImportHouse={street_id:string;house_number:string;resident_count:number;latitude:number|null;longitude:number|null;active:boolean};
export type ImportPreview={rows:ImportHouse[];errors:{row:number;message:string}[]};
export function previewHouseholdCsv(text:string,streets:{id:string;name:string}[],existing:{street_id:string;house_number:string}[]):ImportPreview{
 const parsed=Papa.parse<Record<string,string>>(text,{header:true,skipEmptyLines:'greedy',transformHeader:h=>h.trim().replace(/^\uFEFF/,'')});
 const errors:{row:number;message:string}[]=parsed.errors.map(e=>({row:(e.row??0)+2,message:'CSV tuzilishi noto‘g‘ri: '+e.code}));
 const allowed=['street_name','house_number','resident_count','latitude','longitude','active'];
 if(parsed.meta.fields?.some(f=>!allowed.includes(f)))errors.push({row:1,message:'Faqat namuna ustunlari ruxsat etiladi. Rol, parol yoki shaxsiy hisob ustunlarini qo‘shmang.'});
 const seen=new Set(existing.map(h=>h.street_id+'|'+h.house_number.trim().toLocaleLowerCase()));const rows:ImportHouse[]=[];
 if(parsed.data.length>500||parsed.data.length===0)errors.push({row:1,message:'1–500 qator kiriting.'});
 parsed.data.forEach((r,i)=>{
  const row=i+2, street=streets.find(s=>s.name===r['street_name']?.trim()),house=r['house_number']?.trim()??'',count=Number(r['resident_count']);
  const lat=r['latitude']?.trim()?Number(r['latitude']):null,lng=r['longitude']?.trim()?Number(r['longitude']):null; const active=r['active']?.trim().toLowerCase()??'true';
  if(!street)errors.push({row,message:'Ko‘cha topilmadi.'});
  if(!house||house.length>30)errors.push({row,message:'Uy raqami 1–30 belgi bo‘lsin.'});
  if(!Number.isInteger(count)||count<1||count>1000)errors.push({row,message:'Aholi soni 1–1000 butun son bo‘lsin.'});
  if(lat!==null&&(!Number.isFinite(lat)||lat< -90||lat>90))errors.push({row,message:'Kenglik noto‘g‘ri.'});
  if(lng!==null&&(!Number.isFinite(lng)||lng< -180||lng>180))errors.push({row,message:'Uzunlik noto‘g‘ri.'});
  if(!['true','false',''].includes(active))errors.push({row,message:'Faollik true yoki false bo‘lsin.'});
  if(street){const key=street.id+'|'+house.toLocaleLowerCase();if(seen.has(key))errors.push({row,message:'Takroriy ko‘cha va uy raqami.'});seen.add(key);rows.push({street_id:street.id,house_number:house,resident_count:count,latitude:lat,longitude:lng,active:active!=='false'});}
 });return {rows,errors};
}

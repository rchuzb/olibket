import { createFileRoute } from '@tanstack/react-router';
import { AppShell } from '@/components/olib/AppShell';
import { OperationalSetup } from '@/components/olib/OperationalSetup';
export const Route=createFileRoute('/sozlamalar')({
  staticData: { sitemap: false },head:()=>({meta:[{title:'Operatsion sozlamalar — OlibKet'},{name:'description',content:'Ko‘chalar, xonadonlar, transport va ruxsat etilgan haydovchilarni boshqarish.'},{property:'og:title',content:'Operatsion sozlamalar — OlibKet'},{property:'og:description',content:'Operatsion yozuvlar va tekshirilgan xonadon importi.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:()=> <AppShell role="dispatcher" wide>{()=> <OperationalSetup/>}</AppShell>});

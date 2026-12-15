import { createFileRoute, Link } from "@tanstack/react-router";
import { LogoMark } from "@/components/olib/Logo";

export const Route = createFileRoute("/yoriqnoma")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Namoyish yo‘riqnomasi — OlibKet" },
      { name: "description", content: "OlibKet namoyishini bosqichma-bosqich o‘tkazish." },
      { property: "og:title", content: "Namoyish yo‘riqnomasi — OlibKet" },
      { property: "og:description", content: "Namoyish bosqichlari." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Guide,
});

const steps = [
  "Bosh sahifada “AI dispetcher” rolini tanlang. Email yoki parol so‘ralmaydi: siz uchun alohida sun’iy muhit ochiladi.",
  "“AQILLI REJALASHTIRISH” tugmasini bosing. Muddati o‘tgan ko‘cha birinchi o‘ringa qo‘yiladi, 4 000 kg lik ko‘cha esa xonadon guruhlariga bo‘linadi.",
  "“Rejani tasdiqlashga saqlash”, so‘ng “Rejani tasdiqlash”: reyslar faqat sizning tasdig‘ingizdan keyin jadvalga qo‘shiladi.",
  "Yuqoridagi “Rolni almashtirish” orqali “Haydovchi” ga o‘ting: “Boshlash” → uylar bo‘yicha natijani qayd eting. Transport yuki yangilanadi.",
  "Haydovchi oynasida “Muammo: mashina buzildi” ni bosing.",
  "“AI dispetcher” → “Nosozliklar”: zaxira transportni tanlang yoki “Zaxira yo‘q — qayta rejalashtirish” bilan qolgan xonadonlarni yangi rejaga chiqaring.",
  "“Aholi” roliga o‘ting: “Chiqindi bor” signalini yuboring, bildirishnomalarni ko‘ring, olib ketilganini tasdiqlang yoki e’tiroz bildiring.",
  "“Biznes” roliga o‘ting: tashkilotni ro‘yxatdan o‘tkazing va shartnoma arizasini yuboring.",
  "“AI dispetcher” → “Boshqa” → “Biznes mijozlar va shartnomalar”: arizani ko‘rib chiqing, tarif va muddatni kiritib shartnoma loyihasi holatiga o‘tkazing.",
  "“AI dispetcher” → “Iqtisodiy tahlil”: bazaviy va taklif etilgan qatnovlarni kiritib taqqoslang. Natija DEMO deb belgilanadi.",
  "“Administrator” roli: muhit hajmi, avtobaza va poligon nuqtalari, ulanmagan tashqi xizmatlar ro‘yxati.",
];

function Guide() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <Link to="/" className="flex items-center gap-2 text-primary"><LogoMark className="size-8" /><span className="font-display text-xl font-bold text-foreground">OlibKet</span></Link>
      <h1 className="mt-6 font-display text-3xl font-extrabold">Namoyish yo‘riqnomasi</h1>
      <p className="mt-2 rounded-lg bg-status-warn-soft p-3 text-sm text-status-warn">
        Namoyish uchun hisob kerak emas. Har bir tashrif 12 soatlik alohida sun’iy muhit oladi; barcha yozuvlar DEMO va boshqa tashrif buyuruvchilarga ko‘rinmaydi. Maxsus chiqindi buyurtmalari, shartnoma PDF hujjati, jonli GPS va tashqi xabarnomalar hali ulanmagan.
      </p>
      <ol className="mt-6 space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-lg border bg-card p-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
            <p className="text-sm">{s}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

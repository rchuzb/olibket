import { createFileRoute, Link } from "@tanstack/react-router";
import { LogoMark } from "@/components/olib/Logo";

export const Route = createFileRoute("/yoriqnoma")({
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
  "Bir brauzer oynasida dispetcher hisobini oching (dispetcher@olibket.demo). Kerak bo‘lsa “Demo holatini tiklash” tugmasini bosing.",
  "Boshqa (maxfiy) oynada xonadon hisobini oching (uy7@olibket.demo).",
  "Uchinchi oynada haydovchi hisobini oching (haydovchi@olibket.demo).",
  "Xonadon oynasida “Chiqindi bor” → miqdorni tanlang (7-signal).",
  "Dispetcher oynasida talab 6/10 dan 7/10 ga real vaqtda o‘zgarishini kuzating.",
  "“Yig‘ish tavsiya etiladi” belgisi va sababini ko‘rsating.",
  "“Rejalashtirish”: mashina, haydovchi va vaqt oynasini tanlab tasdiqlang.",
  "Xonadon va haydovchi bildirishnomalarini (qo‘ng‘iroqcha) ko‘rsating.",
  "Haydovchi: “Yo‘nalishni boshlash” → 7-uy uchun “Olib ketildi”.",
  "Xonadon: “Ha, olib ketildi” ni bosing.",
  "Yashil holat va vaqt belgili tarixni ko‘rsating.",
  "Boshqa uy (masalan uy1@olibket.demo) bilan “Yo‘q, olinmadi” — e’tirozni dispetcherda ko‘rsating.",
  "Haydovchi: “Mashina buzildi” → dispetcher “Qayta rejalashtirish” bilan zaxira mashinani belgilaydi.",
  "Xonadon: “Hisob va to‘lovlar” — DEMO belgisi bilan sinov to‘lovini ko‘rsating.",
];

function Guide() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <Link to="/" className="flex items-center gap-2 text-primary"><LogoMark className="size-8" /><span className="font-display text-xl font-bold text-foreground">OlibKet</span></Link>
      <h1 className="mt-6 font-display text-3xl font-extrabold">Namoyish yo‘riqnomasi</h1>
      <p className="mt-2 rounded-lg bg-status-warn-soft p-3 text-sm text-status-warn">
        Bir vaqtda bir nechta rol bilan ishlash uchun alohida brauzer profillari yoki maxfiy oynalardan foydalaning. Barcha demo hisoblar paroli: <code>OlibKet-demo-2026</code>. Ma’lumotlar sintetik.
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

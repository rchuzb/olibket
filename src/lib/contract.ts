import { fmtInt } from "./format";
import { applicationNo, frequencies, orgTypes, wasteCategories } from "./business";

export type ContractInput = {
  provider: { name: string; is_demo: boolean };
  business: { name: string; org_type: string; stir: string; legal_address: string; representative: string; phone: string; email: string | null };
  application: { application_number: number; status: string; waste_category: string; frequency: string; est_weight_kg: number; service_address: string; tariff_uzs_per_tonne: number | null; start_date: string | null; duration_months: number | null; signing_record: string | null };
  /** Decision the tariff equals, when a stored tariff matches it. */
  tariffBasis: string | null;
  /** YYYY-MM-DD the file is produced. */
  generatedOn: string;
};
export type ContractBlock = { kind: "heading" | "text" | "field"; text: string; label?: string };
export type ContractDocument = { title: string; number: string; draft: boolean; banner: string; blocks: ContractBlock[]; fileName: string };

/** A contract file can be produced once staff have set the tariff and term. */
export const contractReady = (a: { status: string; tariff_uzs_per_tonne: number | null }) =>
  a.tariff_uzs_per_tonne !== null && ["draft", "awaiting_signature", "active"].includes(a.status);

const money = fmtInt;
const blank = "____________________";

/** Builds the Uzbek contract text. Anything other than an active contract is labelled as an unsigned draft. */
export function contractDocument(x: ContractInput): ContractDocument {
  const a = x.application, b = x.business;
  const draft = a.status !== "active";
  const tariff = a.tariff_uzs_per_tonne ?? 0;
  const number = applicationNo(a.application_number);
  const demo = x.provider.is_demo ? " DEMO — sun’iy ma’lumotlar asosida tuzilgan namuna." : "";
  const banner = draft
    ? `SHARTNOMA LOYIHASI — IMZOLANMAGAN. Yuridik kuchga ega emas.${demo}`
    : `Imzolash qaydi: ${a.signing_record ?? "kiritilmagan"}. Ushbu fayl tizimdan olingan nusxa bo‘lib, imzolangan asl nusxa o‘rnini bosmaydi.${demo}`;
  const f = (label: string, text: string): ContractBlock => ({ kind: "field", label, text });
  const t = (text: string): ContractBlock => ({ kind: "text", text });
  const h = (text: string): ContractBlock => ({ kind: "heading", text });
  const blocks: ContractBlock[] = [
    f("Shartnoma raqami", `${number}${draft ? " (loyiha)" : ""}`),
    f("Hujjat tayyorlangan sana", x.generatedOn),
    h("1. Tomonlar"),
    f("Ijrochi", `${x.provider.name}. Rekvizitlari (STIR, manzil, bank hisobi, rahbar) imzolashdan oldin to‘ldiriladi.`),
    f("Buyurtmachi", `${b.name} — ${orgTypes[b.org_type] ?? b.org_type}`),
    f("STIR", b.stir),
    f("Yuridik manzil", b.legal_address),
    f("Mas’ul vakil", `${b.representative}, tel. ${b.phone}${b.email ? `, ${b.email}` : ""}`),
    h("2. Shartnoma predmeti"),
    t(`2.1. Ijrochi Buyurtmachining quyidagi manzilida hosil bo‘ladigan chiqindilarni olib ketish xizmatini ko‘rsatadi, Buyurtmachi esa xizmat haqini ushbu shartnomada belgilangan tartibda to‘laydi.`),
    f("Xizmat manzili", a.service_address),
    f("Chiqindi toifasi", wasteCategories[a.waste_category] ?? a.waste_category),
    f("Olib ketish davriyligi", frequencies[a.frequency] ?? a.frequency),
    f("Bir martalik taxminiy og‘irlik", `${money(a.est_weight_kg)} kg (Buyurtmachi ko‘rsatgan taxmin)`),
    h("3. Xizmat narxi va hisob-kitob tartibi"),
    t(`3.1. Xizmat tarifi 1 tonna chiqindi uchun ${money(tariff)} so‘m (QQSsiz).${x.tariffBasis ? ` Asos: ${x.tariffBasis}.` : ""}`),
    t(`3.2. To‘lov haqiqatda olib ketilgan chiqindi og‘irligi bo‘yicha hisoblanadi. Ma’lumot uchun: taxminiy og‘irlik bo‘yicha bir martalik summa ${money((a.est_weight_kg / 1000) * tariff)} so‘m (QQSsiz).`),
    t("3.3. To‘lov muddati va shakli tomonlar tomonidan imzolash vaqtida kelishiladi: " + blank + "."),
    h("4. Tomonlarning majburiyatlari"),
    t("4.1. Ijrochi: chiqindilarni kelishilgan davriylikda olib ketadi; olib ketish vaqti o‘zgarsa Buyurtmachini oldindan xabardor qiladi; olib ketilgan og‘irlik hisobini yuritadi."),
    t("4.2. Buyurtmachi: chiqindilarni kelishilgan joyda va vaqtda tayyorlab qo‘yadi; shartnomada ko‘rsatilmagan toifadagi (xavfli, qurilish, yirik gabaritli) chiqindilarni alohida buyurtma qiladi; xizmat haqini o‘z vaqtida to‘laydi."),
    h("5. Amal qilish muddati"),
    t(`5.1. Shartnoma ${a.start_date ?? blank} sanasidan boshlab ${a.duration_months ?? blank} oy muddatga tuziladi va tomonlar imzolagan paytdan kuchga kiradi.`),
    t("5.2. Shartnoma tomonlarning yozma kelishuvi bilan o‘zgartirilishi yoki muddatidan oldin bekor qilinishi mumkin."),
    h("6. Yakuniy qoidalar"),
    t("6.1. Ushbu shartnomada nazarda tutilmagan masalalar O‘zbekiston Respublikasining amaldagi qonunchiligi bilan tartibga solinadi."),
    t("6.2. Nizolar muzokaralar yo‘li bilan, kelishuvga erishilmasa, qonunchilikda belgilangan tartibda hal qilinadi."),
    ...(draft ? [t("6.3. Ushbu hujjat avtomatik tayyorlangan loyiha bo‘lib, yuridik maslahat emas. Imzolashdan oldin tomonlar va yurist tomonidan tekshirilishi kerak. Tizim elektron imzo qo‘ymaydi.")] : []),
    h("7. Tomonlarning imzolari"),
    f("Ijrochi", x.provider.name),
    f("Imzo va sana", `${blank}   ${blank}`),
    f("Buyurtmachi", b.name),
    f("Imzo va sana", `${blank}   ${blank}`),
  ];
  return { title: "CHIQINDILARNI OLIB KETISH XIZMATINI KO‘RSATISH SHARTNOMASI", number, draft, banner, blocks, fileName: `OlibKet-shartnoma-${number}${draft ? "-loyiha" : ""}.pdf` };
}

/** Names the council decision only when the contract tariff equals a stored tariff. */
export function basisFor(tariffs: { category: string; amount_uzs: number; decision_number: string; decision_date: string; region: string }[], amount: number | null) {
  const t = tariffs.find((x) => x.category === "legal_entity_tonne" && x.amount_uzs === amount);
  return t ? `${t.region} Kengashining ${t.decision_date} sanadagi ${t.decision_number}-son qarori` : null;
}


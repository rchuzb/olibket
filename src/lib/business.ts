export const orgTypes: Record<string, string> = { yatt: "YATT (yakka tartibdagi tadbirkor)", mchj: "MChJ (mas’uliyati cheklangan jamiyat)", other: "Boshqa tashkilot" };
export const frequencies: Record<string, string> = { daily: "Har kuni", twice_weekly: "Haftada 2 marta", weekly: "Haftada 1 marta", biweekly: "2 haftada 1 marta", monthly: "Oyda 1 marta", on_request: "So‘rov bo‘yicha" };
export const wasteCategories: Record<string, string> = { household_like: "Maishiy chiqindiga o‘xshash", packaging: "Qadoq va karton", food: "Oziq-ovqat qoldiqlari", construction: "Qurilish chiqindilari", bulky: "Yirik gabaritli chiqindilar", other: "Boshqa ruxsat etilgan chiqindi" };
export const contractStatuses: Record<string, string> = { submitted: "Ariza yuborildi", in_review: "Ko‘rib chiqilmoqda", needs_fix: "Tuzatish talab qilinadi", draft: "Shartnoma loyihasi", awaiting_signature: "Imzolash kutilmoqda", active: "Amaldagi shartnoma", cancelled: "Bekor qilingan" };
/** Staff transitions mirrored from review_contract_application; the database is the authority. */
export const nextContractStatuses: Record<string, string[]> = {
  submitted: ["in_review", "cancelled"],
  in_review: ["draft", "needs_fix", "cancelled"],
  draft: ["awaiting_signature", "needs_fix", "cancelled"],
  awaiting_signature: ["active", "cancelled"],
  active: ["cancelled"],
  needs_fix: [],
  cancelled: [],
};
export const validStir = (v: string) => /^(\d{9}|\d{14})$/.test(v);
export const applicationNo = (n: number) => `SH-${String(n).padStart(5, "0")}`;

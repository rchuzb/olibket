const TZ = "Asia/Tashkent";

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("uz-UZ", {
    timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
}
export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("uz-UZ", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
export function fmtWindow(start: string | null | undefined, end: string | null | undefined): string {
  if (!start || !end) return "—";
  return `${fmtDateTime(start)} – ${fmtTime(end)}`;
}
export function fmtSum(n: number): string {
  return `${new Intl.NumberFormat("uz-UZ").format(n)} so‘m`;
}
export function daysSince(iso: string, now = Date.now()): number {
  return Math.floor((now - new Date(iso).getTime()) / 86_400_000);
}

/** Convert a datetime-local input value (interpreted as Tashkent time, UTC+5) to ISO. */
export function tashkentLocalToIso(local: string): string {
  return new Date(`${local}:00+05:00`).toISOString();
}
export function isoToTashkentLocal(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

export const amountLabel: Record<string, string> = {
  one_bag: "1 paket",
  two_to_three_bags: "2–3 paket",
  more: "Ko‘proq",
};
export const outcomeLabel: Record<string, string> = {
  collected: "Olib ketildi",
  not_presented: "Chiqindi chiqarilmagan",
  partial: "Qisman olindi",
  unable_to_collect: "Olib ketib bo‘lmadi",
};
export const responseLabel: Record<string, string> = {
  pending: "Tasdiq kutilmoqda",
  confirmed: "Xonadon tasdiqladi",
  disputed: "E’tiroz bildirilgan",
  no_response: "Tasdiqsiz yopilgan",
  not_applicable: "Tasdiq talab qilinmaydi",
};
export const routeStatusLabel: Record<string, string> = {
  scheduled: "Rejalashtirilgan",
  in_progress: "Jarayonda",
  delayed: "Kechikmoqda",
  completed: "Yakunlangan",
  cancelled: "Bekor qilingan",
};
export const requestStatusLabel: Record<string, string> = {
  open: "Ochiq",
  assigned: "Rejalashtirilgan",
  awaiting_confirmation: "Tasdiq kutilmoqda",
  disputed: "E’tiroz mavjud",
  closed: "Yopilgan",
};
export const disputeStatusLabel: Record<string, string> = {
  open: "Ochiq",
  in_review: "Ko‘rib chiqilmoqda",
  resolved: "Hal qilingan",
};

export function errorMessage(e: unknown): string {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "Internet aloqasi yo‘q. Amal yuborilmadi — qayta urinib ko‘ring.";
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
    const m = (e as { message: string }).message;
    if (m.includes("Failed to fetch")) return "Serverga ulanib bo‘lmadi. Amal yuborilmadi — qayta urinib ko‘ring.";
    return m;
  }
  return "Kutilmagan xatolik yuz berdi";
}

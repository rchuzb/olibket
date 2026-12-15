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
/** Groups thousands with spaces the same way in every browser (some lack Uzbek number formatting). */
export function fmtInt(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
export function fmtSum(n: number): string {
  return `${fmtInt(n)} so‘m`;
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

/** Tashkent calendar day (YYYY-MM-DD) of an instant. */
function tkDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
/** Plain customer label such as "Bugun, 20:00–22:00" (Asia/Tashkent). */
export function friendlyWindow(start: string, end: string, now: Date = new Date()): string {
  const s = new Date(start);
  const day = tkDay(s);
  const today = tkDay(now);
  const tomorrow = tkDay(new Date(now.getTime() + 86_400_000));
  const yesterday = tkDay(new Date(now.getTime() - 86_400_000));
  const label = day === today ? "Bugun" : day === tomorrow ? "Ertaga" : day === yesterday ? "Kecha"
    : new Intl.DateTimeFormat("uz-UZ", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(s);
  return `${label}, ${fmtTime(start)}–${fmtTime(end)}`;
}

/** Street name, then natural house number (1, 2, … 10). */
export function compareHouse(streetA: string, houseA: string, streetB: string, houseB: string): number {
  return streetA.localeCompare(streetB, "uz") || houseA.localeCompare(houseB, "uz", { numeric: true });
}

/** Plain relative age such as "40 daqiqa oldin", "3 soat oldin", "2 kun oldin". */
export function fmtAgo(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (m < 1) return "hozirgina";
  if (m < 60) return `${m} daqiqa oldin`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} soat oldin`;
  return `${Math.floor(h / 24)} kun oldin`;
}

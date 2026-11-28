export type StreetDemandRow = {
  latitude?: number | null;
  longitude?: number | null;
  street_id: string;
  name: string;
  active_households: number;
  demand_households: number;
  unscheduled_households: number;
  demand_threshold_percent: number;
  maximum_wait_days: number;
  oldest_open_at: string | null;
  request_count?: number;
  next_route_id: string | null;
  next_route_status: string | null;
  next_route_start: string | null;
  next_route_end: string | null;
  last_completed_collection_at: string | null;
};

export function thresholdCount(activeHouseholds: number, percent: number): number {
  return Math.ceil((activeHouseholds * percent) / 100);
}

export type Recommendation = {
  recommended: boolean;
  priority: number; // lower = more urgent; 99 = none
  reasons: string[];
};

const DAY = 86_400_000;
const APPROACHING_DAYS = 3;

/**
 * Transparent rule-based recommendation. Order: overdue commitments, approaching
 * deadlines, threshold reached. Streets with an active route are not recommended again.
 */
export function recommend(row: StreetDemandRow, now = Date.now()): Recommendation {
  const reasons: string[] = [];
  let priority = 99;
  const threshold = thresholdCount(row.active_households, row.demand_threshold_percent);

  if (row.next_route_id) {
    const promisedEnd = row.next_route_end ? new Date(row.next_route_end).getTime() : null;
    if (promisedEnd !== null && promisedEnd < now) {
      return { recommended: true, priority: 0, reasons: ["Va’da qilingan yig‘ish vaqti o‘tgan."] };
    }
    if (promisedEnd !== null && promisedEnd - now <= DAY) {
      return { recommended: true, priority: 0.5, reasons: ["Va’da qilingan yig‘ish muddati yaqinlashmoqda — mavjud reysni bajaring."] };
    }
    if (row.next_route_status === "delayed") {
      return { recommended: true, priority: 0, reasons: ["Jadval kechikmoqda — yangi mashina yoki vaqt kerak"] };
    }
    return { recommended: false, priority: 99, reasons: ["Faol jadval mavjud"] };
  }

  if (row.unscheduled_households === 0) return { recommended: false, priority: 99, reasons: [] };

  if (row.oldest_open_at) {
    const waitedDays = (now - new Date(row.oldest_open_at).getTime()) / DAY;
    if (waitedDays >= row.maximum_wait_days) {
      priority = Math.min(priority, 1);
      reasons.push(`Eng eski so‘rov ${Math.floor(waitedDays)} kun kutmoqda (chegara ${row.maximum_wait_days} kun) — muddat o‘tgan`);
    } else if (row.maximum_wait_days - waitedDays <= APPROACHING_DAYS) {
      priority = Math.min(priority, 2);
      reasons.push(`Kutish muddati yaqinlashmoqda: ${Math.ceil(row.maximum_wait_days - waitedDays)} kun qoldi`);
    }
  }
  if (row.demand_households >= threshold && threshold > 0) {
    priority = Math.min(priority, 3);
    reasons.push(`Talab chegarasi to‘lgan: ${row.demand_households}/${row.active_households}.`);
  }
  return { recommended: reasons.length > 0, priority, reasons };
}

/** Geographic proximity only, not a verified road route. */
export function nearbyStreets(origin: StreetDemandRow, streets: StreetDemandRow[]): StreetDemandRow[] {
  if (origin.latitude == null || origin.longitude == null) return [];
  const lat=origin.latitude, lng=origin.longitude;
  return streets.filter(s => s.street_id !== origin.street_id && !s.next_route_id && s.unscheduled_households > 0 && s.latitude != null && s.longitude != null && Math.hypot((s.latitude-lat)*111_000,(s.longitude-lng)*85_000) <= 500);
}

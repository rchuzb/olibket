/** Shared route-timeliness and stop-state rules. Used by dashboards, route lists, reports and filters. */
export type RouteLike = { status?: string; route_status?: string; planned_start_at: string; planned_end_at: string; actual_completed_at?: string | null; delay_reason?: string | null };
export const UNRESOLVED = ['scheduled', 'in_progress', 'delayed'];
const st = (r: RouteLike) => r.status ?? r.route_status ?? '';
export function routeTimeliness(r: RouteLike, now = Date.now()) {
  const status = st(r);
  const unresolved = UNRESOLVED.includes(status);
  const explicitDelay = status === 'delayed';
  const overdue = unresolved && Date.parse(r.planned_end_at) < now;
  const completedLate = status === 'completed' && !!r.actual_completed_at && Date.parse(r.actual_completed_at) > Date.parse(r.planned_end_at);
  return { explicitDelay, overdue, completedLate, needsAttention: explicitDelay || overdue };
}
/** Distinct route ids needing attention (explicit delay OR overdue). */
export function attentionRouteIds<T extends RouteLike & { route_id: string }>(rows: T[], now = Date.now()): Set<string> {
  return new Set(rows.filter(r => routeTimeliness(r, now).needsAttention).map(r => r.route_id));
}
export const routeNo = (n: number | null | undefined) => (n == null ? 'Reys' : `Reys №${String(n).padStart(3, '0')}`);

export type StopState = 'queued' | 'in_progress' | 'overdue' | 'partial' | 'not_presented' | 'unable' | 'collected';
export type StopLike = RouteLike & { driver_outcome: string | null };
/** Execution state of one route stop. Independent of the household response. */
export function stopState(s: StopLike, now = Date.now()): StopState {
  if (s.driver_outcome === 'collected') return 'collected';
  if (s.driver_outcome === 'partial') return 'partial';
  if (s.driver_outcome === 'not_presented') return 'not_presented';
  if (s.driver_outcome === 'unable_to_collect') return 'unable';
  if (UNRESOLVED.includes(st(s)) && Date.parse(s.planned_end_at) < now) return 'overdue';
  if (st(s) === 'in_progress') return 'in_progress';
  return 'queued';
}
export const stopStateLabel: Record<StopState, string> = {
  queued: 'Navbatda', in_progress: 'Jarayonda', overdue: 'Muddati o‘tgan', partial: 'Qisman bajarilgan',
  not_presented: 'Chiqindi chiqarilmagan', unable: 'Olib ketib bo‘lmadi', collected: 'Haydovchi olib ketilgan deb belgilagan',
};

export type StreetActionInput = { hasRoute: boolean; overdue: boolean; vehicleBroken: boolean; unassigned: number; demand: number; everCollected: boolean };
export type StreetAction = { id: 'schedule' | 'schedule_next' | 'open' | 'assign' | 'review' | 'reschedule' | 'backup_vehicle'; label: string };
/** Contextual dispatcher actions for a street card; never offers a second route when one is unresolved. */
export function streetActions(s: StreetActionInput): { actions: StreetAction[]; note: string | null } {
  if (!s.hasRoute) {
    if (s.demand === 0) return { actions: [{ id: 'schedule', label: 'Rejalashtirish' }], note: 'Hozir ochiq so‘rov yo‘q — rejalashtirish ixtiyoriy.' };
    return { actions: [s.everCollected ? { id: 'schedule_next', label: 'Keyingi yig‘ishni rejalash' } : { id: 'schedule', label: 'Rejalashtirish' }], note: null };
  }
  const a: StreetAction[] = [];
  if (s.vehicleBroken) a.push({ id: 'backup_vehicle', label: 'Zaxira transport biriktirish' });
  if (s.overdue) a.push({ id: 'review', label: 'Reysni ko‘rib chiqish' }, { id: 'reschedule', label: 'Qayta rejalashtirish' });
  if (s.unassigned > 0) a.push({ id: 'assign', label: 'Yangi so‘rovlarni biriktirish' });
  if (!a.length) a.push({ id: 'open', label: 'Reysni ochish' });
  return { actions: a, note: 'Ko‘chada yakunlanmagan reys bor — yangi reys yaratilmaydi, mavjudini yangilang.' };
}

export type TodayBucket = 'queued' | 'in_progress' | 'late' | 'completed';
const tkDay = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
/**
 * "Bugungi reyslar": routes planned for today (Asia/Tashkent), every in-progress route, and every
 * unfinished overdue/delayed route from earlier days, plus routes completed that were planned today.
 * Cancelled routes and completed routes from other days are excluded.
 */
export function todayRouteBucket(r: RouteLike, now = Date.now()): TodayBucket | null {
  const status = st(r);
  if (status === 'completed') return tkDay(Date.parse(r.planned_start_at)) === tkDay(now) ? 'completed' : null;
  if (!UNRESOLVED.includes(status)) return null;
  const t = routeTimeliness(r, now);
  if (t.needsAttention) return 'late';
  if (status === 'in_progress') return 'in_progress';
  return tkDay(Date.parse(r.planned_start_at)) === tkDay(now) ? 'queued' : null;
}
/** True when a late route started on an earlier Tashkent day (explained in the list). */
export const fromEarlierDay = (r: RouteLike, now = Date.now()) => tkDay(Date.parse(r.planned_start_at)) < tkDay(now);

/** Whether a street can be added to an existing route; mirrors add_street_to_route server rules. */
export function addStreetEligibility(r: RouteLike & { streetIds: string[] }, streetId: string, now = Date.now()): { ok: boolean; reason: string | null } {
  const status = st(r);
  if (status === 'completed' || status === 'cancelled') return { ok: false, reason: 'Yakunlangan yoki bekor qilingan' };
  if (status === 'in_progress') return { ok: false, reason: 'Reys boshlangan — keyingi reysni tanlang' };
  if (Date.parse(r.planned_end_at) <= now) return { ok: false, reason: 'Va’da vaqti o‘tgan — avval yangi vaqt belgilang' };
  if (r.streetIds.includes(streetId)) return { ok: false, reason: 'Ko‘cha allaqachon shu reysda' };
  return { ok: true, reason: null };
}

/** "Bugungi reyslar" summary: completed / all planned today, plus unfinished late routes from earlier days (shown separately). */
export function todaySummary(routes: RouteLike[], now = Date.now()) {
  const today = routes.filter(r => st(r) !== 'cancelled' && tkDay(Date.parse(r.planned_start_at)) === tkDay(now));
  const done = today.filter(r => st(r) === 'completed').length;
  const carried = routes.filter(r => todayRouteBucket(r, now) === 'late' && fromEarlierDay(r, now)).length;
  return { done, total: today.length, carried };
}
/** Tashkent day bounds as ISO strings, for querying today's routes. */
export function tashkentDayBounds(now = Date.now()) { const d = tkDay(now); return { from: `${d}T00:00:00+05:00`, to: `${d}T23:59:59.999+05:00` }; }

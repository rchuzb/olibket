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

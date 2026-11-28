import { describe, expect, it } from 'vitest';
import { attentionRouteIds, routeTimeliness, stopState } from '@/lib/timeliness';
const now = Date.parse('2026-11-28T12:00:00Z');
const base = { route_id: 'r1', status: 'scheduled', planned_start_at: '2026-11-28T14:00:00Z', planned_end_at: '2026-11-28T16:00:00Z', driver_outcome: null };
describe('route timeliness', () => {
  it('a route scheduled later today is not overdue', () => { expect(routeTimeliness(base, now).overdue).toBe(false); expect(stopState(base, now)).toBe('queued'); });
  it('an unstarted route past its end is overdue', () => { const r = { ...base, planned_end_at: '2026-11-28T11:00:00Z' }; expect(routeTimeliness(r, now).overdue).toBe(true); expect(stopState(r, now)).toBe('overdue'); });
  it('explicit delay is distinct from overdue', () => { const t = routeTimeliness({ ...base, status: 'delayed' }, now); expect(t.explicitDelay).toBe(true); expect(t.overdue).toBe(false); });
  it('completed late is detected and is not attention', () => { const t = routeTimeliness({ ...base, status: 'completed', actual_completed_at: '2026-11-28T17:00:00Z' }, now); expect(t.completedLate).toBe(true); expect(t.needsAttention).toBe(false); });
  it('counts a route that is both delayed and overdue once', () => {
    const rows = [{ ...base, status: 'delayed', planned_end_at: '2026-11-28T11:00:00Z' }, { ...base, status: 'delayed', planned_end_at: '2026-11-28T11:00:00Z' }];
    expect(attentionRouteIds(rows, now).size).toBe(1);
  });
  it('a recorded outcome wins over overdue', () => expect(stopState({ ...base, planned_end_at: '2026-11-28T11:00:00Z', driver_outcome: 'partial' }, now)).toBe('partial'));
});
import { streetActions } from '@/lib/timeliness';
describe('street actions', () => {
  const b = { hasRoute: true, overdue: false, vehicleBroken: false, unassigned: 0, demand: 3, everCollected: true };
  it('existing route opens instead of scheduling a second one', () => expect(streetActions(b).actions.map(a => a.id)).toEqual(['open']));
  it('unassigned requests on a routed street are actionable', () => expect(streetActions({ ...b, unassigned: 2 }).actions.map(a => a.id)).toContain('assign'));
  it('overdue route offers review and reschedule', () => expect(streetActions({ ...b, overdue: true }).actions.map(a => a.id)).toEqual(['review', 'reschedule']));
  it('broken vehicle offers backup vehicle', () => expect(streetActions({ ...b, vehicleBroken: true }).actions[0]?.id).toBe('backup_vehicle'));
  it('completed street with demand offers next collection', () => expect(streetActions({ ...b, hasRoute: false }).actions[0]?.id).toBe('schedule_next'));
});

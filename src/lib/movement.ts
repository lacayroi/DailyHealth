export type MovementSource = 'Garmin' | 'iPhone';
export type MovementMetric = 'steps' | 'distanceKm' | 'walkingMinutes';
export type MovementDay = Partial<Record<MovementMetric, { value: number; source: MovementSource }>>;
export type MovementHistory = Record<string, MovementDay>;

export function validMovement(raw: unknown): raw is MovementHistory {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  return Object.entries(raw).every(([date, day]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !day || typeof day !== 'object' || Array.isArray(day)) return false;
    return Object.keys(day).length > 0 && Object.entries(day).every(([key, item]) => {
      const metric = item as MovementDay[MovementMetric];
      return ['steps', 'distanceKm', 'walkingMinutes'].includes(key) && !!metric
        && ['Garmin', 'iPhone'].includes(metric.source) && Number.isFinite(metric.value) && metric.value >= 0;
    });
  });
}

export interface MovementRow { day: string; source: MovementSource; steps: number | null; distance_km: number | null }

function mergeDay(current: MovementDay | undefined, incoming: MovementDay) {
  let next = current;
  for (const key of Object.keys(incoming) as MovementMetric[]) {
    const item = incoming[key]!, old = current?.[key];
    if (old && (old.source === item.source ? old.value >= item.value : old.source === 'Garmin')) continue;
    next = { ...next, [key]: item };
  }
  return next;
}

/** Garmin wins per metric; within one source a day's total only grows. */
export function mergeMovement(current: MovementHistory, incoming: MovementHistory): MovementHistory {
  let next = current;
  for (const [date, day] of Object.entries(incoming)) {
    const merged = mergeDay(current[date], day);
    if (merged && merged !== current[date]) {
      if (next === current) next = { ...current };
      next[date] = merged;
    }
  }
  return next;
}

export function remoteMovement(rows: MovementRow[]): MovementHistory {
  const history: MovementHistory = {};
  for (const { day, source, steps, distance_km } of rows) {
    const metrics: MovementDay = {};
    if (steps !== null) metrics.steps = { value: Math.round(Number(steps)), source };
    if (distance_km !== null) metrics.distanceKm = { value: Number(distance_km), source };
    const merged = mergeDay(history[day], metrics);
    if (merged) history[day] = merged;
  }
  return history;
}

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

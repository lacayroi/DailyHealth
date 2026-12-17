import { describe, expect, it } from 'vitest';
import { readAppleHealth } from '../src/lib/appleHealth';
import { emptyData, isAppData } from '../src/lib/model';

describe('Apple Health export', () => {
  it('chooses a source per measurement and local day independently of record order', async () => {
    const day = '2026-12-15 00:30:00 +0700';
    const record = (source: string, count: number) => `<Record sourceName="${source}" startDate="${day}" type="HKQuantityTypeIdentifierStepCount" unit="count" value="${count}"/>`;
    const raw = `<?xml version="1.0"?><!DOCTYPE HealthData [<!ELEMENT HealthData ANY>]><HealthData>
      ${record('iPhone', 100)}${record('Connect', 15)}${record('iPhone', 200)}${record('Garmin Connect', 4)}
      <Record sourceName="My phone" device="model:iPhone" startDate="${day}" type="HKQuantityTypeIdentifierDistanceWalkingRunning" unit="mi" value="1"/>
      <Workout sourceName="Connect" startDate="${day}" workoutActivityType="HKWorkoutActivityTypeWalking" duration="600" durationUnit="s"/>
      <Record sourceName="iPhone" startDate="2026-12-16" type="HKQuantityTypeIdentifierStepCount" unit="count" value="0"/>
      <Record sourceName="iPhone" startDate="2026-12-17" type="HKQuantityTypeIdentifierHeartRate" unit="count/min" value="75"/>
    </HealthData>`;
    const days = await readAppleHealth(new Blob([raw]), false);
    expect(days).toEqual({
      '2026-12-15': { steps: { value: 19, source: 'Garmin' }, distanceKm: { value: 1.609344, source: 'iPhone' }, walkingMinutes: { value: 10, source: 'Garmin' } },
      '2026-12-16': { steps: { value: 0, source: 'iPhone' } },
    });
    expect(isAppData({ ...emptyData(), movement: days })).toBe(true);
    expect(isAppData({ ...emptyData(), movement: { '2026-12-15': { steps: { value: -1, source: 'iPhone' } } } })).toBe(false);
  });
  it('rejects truncated XML and unrelated documents', async () => {
    for (const xml of ['<HealthData><Record/>', '<ClinicalDocument/>']) {
      await expect(readAppleHealth(new Blob([xml]), false)).rejects.toThrow();
    }
  });
});

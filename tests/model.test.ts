import { describe, expect, it } from 'vitest';
import { dailyGuidance, demoData, doseKey, emptyData, isAppData, localDate, periodDates, scheduledDoses, shiftDate, summarize } from '../src/lib/model';

describe('health records and calendar', () => {
  it('does not silently infer a seizure-free day from missing data', () => {
    const s = summarize(emptyData(), 7);
    expect(s.recordedDays).toBe(0); expect(s.seizures).toHaveLength(0); expect(s.averageSleep).toBeNull();
    expect(s.adherence).toBeNull();
  });
  it('handles month and year boundaries in local dates', () => {
    expect(shiftDate('2027-01-01', -1)).toBe('2026-12-31');
    expect(periodDates(3, '2026-03-01')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });
  it('uses individual sleep target and preserves unknown sleep', () => {
    const d = emptyData(); d.profile.sleepGoal = 7;
    d.checkIns = [{ date: localDate(), sleep: null, mood: 3, stress: 2, exercise: 0, notes: '', seizureFree: false }];
    expect(summarize(d, 7).averageSleep).toBeNull();
    expect(dailyGuidance(d)[0].title).toBe('Giữ một nhịp ngủ đều đặn');
    d.checkIns[0].sleep = 5; expect(dailyGuidance(d)[0].title).toContain('nghỉ ngơi');
  });
  it('keeps demo data independent from a real empty profile', () => {
    const real = emptyData(), demo = demoData(); demo.profile.name = 'Test';
    expect(real.profile.name).toBe(''); expect(real.medications).toHaveLength(0);
    expect(isAppData(demo)).toBe(true);
  });
});
describe('dose reports', () => {
  const data = () => { const d = emptyData(); d.medications = [{ id: 'm1', name: 'Theo đơn', dose: 'Theo đơn', times: ['07:00', '19:00'], startDate: '2026-12-15' }]; return d; };
  it('excludes future doses from adherence denominator', () => {
    const d = data(); d.doses[doseKey('m1', '2026-12-15', '07:00')] = { status: 'taken', recordedAt: '2026-12-15T07:00:00' };
    const s = summarize(d, 7, new Date('2026-12-15T12:00:00'));
    expect(s.scheduled).toBe(1); expect(s.taken).toBe(1); expect(s.adherence).toBe(100); expect(s.unconfirmed).toBe(0);
  });
  it('separates explicitly skipped and unconfirmed doses', () => {
    const d = data(); d.doses[doseKey('m1', '2026-12-15', '07:00')] = { status: 'skipped', recordedAt: '2026-12-15T08:00:00' };
    const s = summarize(d, 1, new Date('2026-12-15T23:00:00'));
    expect(s.skipped).toBe(1); expect(s.unconfirmed).toBe(1); expect(s.taken).toBe(0);
  });
  it('preserves historical doses when a schedule is archived', () => {
    const d = data(); d.medications[0].archivedAt = new Date('2026-12-15T13:00:00').toISOString();
    expect(scheduledDoses(d, '2026-12-15')).toHaveLength(1);
    expect(scheduledDoses(d, '2026-12-16')).toHaveLength(0);
    expect(scheduledDoses(d, '2026-12-14')).toHaveLength(0);
  });
});
describe('backup validation', () => {
  it('accepts current schema and rejects malformed health data', () => {
    expect(isAppData(emptyData())).toBe(true);
    expect(isAppData({ ...emptyData(), medications: [{ id: 'm', name: 'x', dose: 'x', startDate: '2026-12-15', times: ['25:99'] }] })).toBe(false);
    expect(isAppData({ ...emptyData(), profile: { ...emptyData().profile, sleepGoal: -1 } })).toBe(false);
    expect(isAppData({ ...emptyData(), seizures: [{ id: 's', occurredAt: 'invalid', duration: null, kind: 'x', notes: '' }] })).toBe(false);
    expect(isAppData(null)).toBe(false);
  });
});

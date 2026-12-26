import { describe, expect, it } from 'vitest';
import { allowedPushEndpoint, projectedStockDays, scheduledCandidates } from '../supabase/functions/_shared/schedule';
import { emptyData } from '../src/lib/model';
const settings = { medication_enabled: true, daily_enabled: true, weekly_enabled: true, monthly_enabled: true, yearly_enabled: true, digest_time: '07:00:00' };
describe('background reminder scheduling', () => {
  it('uses the saved IANA timezone, tolerates short Cron delays and deduplicates jobs', () => {
    const data = emptyData(); data.profile.timezone = 'Asia/Ho_Chi_Minh';
    data.medications = [{ id: 'a', name: 'x', dose: 'x', times: ['07:00'], startDate: '2026-12-15' }];
    const jobs = scheduledCandidates(data, settings, new Date('2026-12-15T00:03:00Z'));
    expect(jobs.map(j => j.kind)).toEqual(['medication', 'daily']);
    expect(scheduledCandidates(data, settings, new Date('2026-12-15T00:07:00Z'))).toEqual([]);
  });
  it('does not remind a confirmed or archived medication', () => {
    const data = emptyData(); data.profile.timezone = 'Asia/Ho_Chi_Minh';
    data.medications = [{ id: 'a', name: 'x', dose: 'x', times: ['07:00'], startDate: '2026-12-15' }];
    data.doses['a|2026-12-15|07:00'] = { status: 'taken', recordedAt: '2026-12-15T00:00:00Z' };
    expect(scheduledCandidates(data, settings, new Date('2026-12-15T00:01:00Z')).map(j => j.kind)).toEqual(['daily']);
    data.doses = {}; data.medications[0].archivedAt = '2026-12-14T23:59:00Z';
    expect(scheduledCandidates(data, settings, new Date('2026-12-15T00:01:00Z')).map(j => j.kind)).toEqual(['daily']);
  });
  it('schedules year and month reports only on the correct local date', () => {
    const data = emptyData(); data.profile.timezone = 'Asia/Ho_Chi_Minh';
    expect(scheduledCandidates(data, settings, new Date('2026-12-31T00:00:00Z')).map(j => j.kind)).toEqual(['daily']);
    expect(scheduledCandidates(data, settings, new Date('2027-01-01T00:00:00Z')).map(j => j.kind)).toEqual(['daily', 'monthly', 'yearly']);
  });
  it('blocks private network and arbitrary URL endpoints before making a Web Push request', () => {
    expect(allowedPushEndpoint('https://fcm.googleapis.com/fcm/send/example')).toBe(true);
    expect(allowedPushEndpoint('https://web.push.apple.com/example')).toBe(true);
    for (const url of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/', 'https://169.254.169.254/', 'https://fcm.googleapis.com.evil.example/', 'https://user:pass@fcm.googleapis.com/', 'https://fcm.googleapis.com:8443/']) expect(allowedPushEndpoint(url)).toBe(false);
  });
});
describe('background refill and visit reminders', () => {
  const on = { ...settings, weekly_enabled: false, monthly_enabled: false, yearly_enabled: false };
  const stocked = (count: number) => {
    const data = emptyData(); data.profile.timezone = 'Asia/Ho_Chi_Minh';
    // Counted at 12:00 local on 15 December; doses at 08:00 and 20:00.
    data.medications = [{ id: 'a', name: 'x', dose: 'x', times: ['08:00', '20:00'], startDate: '2026-12-01', stock: { count, perDose: 1, updatedAt: '2026-12-15T05:00:00Z' } }];
    return data;
  };
  const at7 = (day: number) => new Date(Date.UTC(2026, 11, day, 0, 1));
  const refills = (data: ReturnType<typeof stocked>, now: Date, s = on) => scheduledCandidates(data, s, now).filter(j => j.kind === 'refill').map(j => j.key.split('|').at(-1));
  it('projects stock from the schedule even when confirmations were not synced', () => {
    const data = stocked(20);
    expect(projectedStockDays(data, data.medications[0], at7(15))).toBe(10);
    expect(projectedStockDays(data, data.medications[0], at7(17))).toBe(8);
    data.doses['a|2026-12-15|20:00'] = { status: 'taken', recordedAt: '2026-12-15T13:00:00Z' };
    expect(projectedStockDays(data, data.medications[0], at7(17))).toBe(8);
    for (const key of ['a|2026-12-15|20:00', 'a|2026-12-16|08:00', 'a|2026-12-16|20:00']) data.doses[key] = { status: 'skipped', recordedAt: '2026-12-16T13:00:00Z' };
    expect(projectedStockDays(data, data.medications[0], at7(17))).toBe(10);
  });
  it('uses one key per stage so each stage is sent once per count', () => {
    const data = stocked(20);
    expect([17, 18, 19, 21, 22, 23, 24, 30].map(d => refills(data, at7(d))[0])).toEqual([undefined, '7', '7', '7', '3', '3', '1', '1']);
    expect(refills(data, new Date('2026-12-24T03:00:00Z'))).toEqual([]);
    expect(refills(data, at7(24), { ...on, medication_enabled: false })).toEqual([]);
    data.medications[0].archivedAt = '2026-12-20T00:00:00Z'; expect(refills(data, at7(24))).toEqual([]);
  });
  it('reminds of a visit a week before, the day before and on the day', () => {
    const data = emptyData(); data.profile.timezone = 'Asia/Ho_Chi_Minh'; data.profile.nextAppointment = '2027-01-02';
    const visit = (now: string, s = on) => scheduledCandidates(data, s, new Date(now)).filter(j => j.kind === 'appointment').map(j => [j.key, j.day]);
    expect(visit('2026-12-26T00:00:00Z')).toEqual([['appointment|2027-01-02|7', undefined]]);
    expect(visit('2026-12-28T00:00:00Z')).toEqual([]);
    expect(visit('2027-01-01T00:00:00Z')).toEqual([['appointment|2027-01-02|1', 'tomorrow']]);
    expect(visit('2027-01-02T00:00:00Z')).toEqual([['appointment|2027-01-02|0', 'today']]);
    expect(visit('2027-01-03T00:00:00Z')).toEqual([]);
  });
  it('skips the same-day visit reminder for evening bulletins', () => {
    const data = emptyData(); data.profile.timezone = 'Asia/Ho_Chi_Minh'; data.profile.nextAppointment = '2027-01-02';
    const evening = { ...on, digest_time: '20:00:00' };
    expect(scheduledCandidates(data, evening, new Date('2027-01-02T13:00:00Z')).map(j => j.kind)).toEqual(['daily']);
    expect(scheduledCandidates(data, evening, new Date('2027-01-01T13:00:00Z')).map(j => j.kind)).toEqual(['daily', 'appointment']);
  });
});

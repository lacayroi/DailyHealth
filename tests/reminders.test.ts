import { describe, expect, it } from 'vitest';
import { allowedPushEndpoint, scheduledCandidates } from '../supabase/functions/_shared/schedule';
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

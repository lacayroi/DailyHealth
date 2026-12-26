import type { AppData } from '../../../src/lib/model.ts';
export interface ReminderSettings {
  medication_enabled: boolean; daily_enabled: boolean; weekly_enabled: boolean;
  monthly_enabled: boolean; yearly_enabled: boolean; digest_time: string;
}
export function zonedParts(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
  const get = (key: string) => parts.find(p => p.type === key)!.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}`, weekday: get('weekday') };
}
export function scheduledCandidates(data: AppData, settings: ReminderSettings, now = new Date()) {
  const jobs = new Map<string, string>();
  // A short recovery window handles ordinary Cron jitter; no all-day replay.
  for (let ago = 0; ago < 6; ago++) {
    const instant = new Date(now.getTime() - ago * 60000);
    const slot = zonedParts(instant, data.profile.timezone);
    if (settings.medication_enabled) for (const medication of data.medications) {
      if (medication.startDate > slot.date || (medication.archivedAt && Date.parse(medication.archivedAt) <= instant.getTime())) continue;
      if (!medication.times.includes(slot.time) || data.doses[`${medication.id}|${slot.date}|${slot.time}`]) continue;
      jobs.set(`medication|${medication.id}|${slot.date}|${slot.time}`, 'medication');
    }
    if (slot.time === settings.digest_time.slice(0, 5)) {
      if (settings.daily_enabled) jobs.set(`daily|${slot.date}`, 'daily');
      if (settings.weekly_enabled && slot.weekday === 'Mon') jobs.set(`weekly|${slot.date}`, 'weekly');
      if (settings.monthly_enabled && slot.date.endsWith('-01')) jobs.set(`monthly|${slot.date}`, 'monthly');
      if (settings.yearly_enabled && slot.date.endsWith('-01-01')) jobs.set(`yearly|${slot.date}`, 'yearly');
    }
  }
  return [...jobs].map(([key, kind]) => ({ key, kind }));
}
/** Local date when the daily weather bulletin is due, with the same recovery window as other reminders. */
export function environmentDue(timezone: string, digestTime: string, now = new Date()) {
  for (let ago = 0; ago < 6; ago++) {
    const slot = zonedParts(new Date(now.getTime() - ago * 60000), timezone);
    if (slot.time === digestTime.slice(0, 5)) return slot.date;
  }
  return null;
}
export function allowedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443') && (
      url.hostname === 'fcm.googleapis.com' || url.hostname === 'web.push.apple.com' ||
      url.hostname === 'updates.push.services.mozilla.com' || url.hostname.endsWith('.notify.windows.com')
    );
  } catch { return false; }
}

import { appointmentSoon } from '../../../src/lib/care.ts';
import type { AppData, Medication } from '../../../src/lib/model.ts';
export interface ReminderJob { key: string; kind: string; day?: string; tips?: string[]; }
export interface ReminderSettings {
  medication_enabled: boolean; daily_enabled: boolean; weekly_enabled: boolean;
  monthly_enabled: boolean; yearly_enabled: boolean; digest_time: string;
}
export function zonedParts(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
  const get = (key: string) => parts.find(p => p.type === key)!.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}`, weekday: get('weekday') };
}
/**
 * Days of medicine left, assuming every scheduled dose since the last count was taken unless marked skipped.
 * The synced snapshot can miss recent confirmations, so this errs towards reminding early.
 */
export function projectedStockDays(data: AppData, medication: Medication, now = new Date()) {
  const { stock, times } = medication;
  if (!stock || !times.length) return null;
  const since = zonedParts(new Date(stock.updatedAt), data.profile.timezone), end = zonedParts(now, data.profile.timezone);
  let used = 0;
  // A year without a new count is far past any stock that could still be tracked usefully.
  const day = new Date(`${since.date}T12:00:00Z`);
  for (let i = 0; i < 366; i++, day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    if (date > end.date) break;
    if (date < medication.startDate) continue;
    used += times.filter(time => (date > since.date || time > since.time) && (date < end.date || time <= end.time)
      && data.doses[`${medication.id}|${date}|${time}`]?.status !== 'skipped').length;
  }
  return Math.floor(Math.max(0, stock.count - used * stock.perDose) / (stock.perDose * times.length) + 1e-9);
}
/** Refill: once each at 7, 3 and 1 days left per count. Visits: 7 days before, the day before and that day. */
function careJobs(data: AppData, settings: ReminderSettings, slot: { date: string; time: string }, now: Date) {
  const jobs: ReminderJob[] = [];
  if (settings.medication_enabled) for (const medication of data.medications) {
    if (medication.archivedAt) continue;
    const days = projectedStockDays(data, medication, now);
    if (days !== null && days <= 7) jobs.push({ key: `refill|${medication.id}|${medication.stock!.updatedAt}|${days <= 1 ? 1 : days <= 3 ? 3 : 7}`, kind: 'refill' });
  }
  if (settings.daily_enabled) {
    const days = appointmentSoon(data.profile.nextAppointment, slot.date);
    // An evening bulletin on the day itself would arrive after the visit.
    if (days === 7 || days === 1 || (days === 0 && slot.time < '18:00'))
      jobs.push({ key: `appointment|${data.profile.nextAppointment}|${days}`, kind: 'appointment', day: days === 0 ? 'today' : days === 1 ? 'tomorrow' : undefined });
  }
  return jobs;
}
export function scheduledCandidates(data: AppData, settings: ReminderSettings, now = new Date()): ReminderJob[] {
  const jobs = new Map<string, string>();
  let care: ReminderJob[] = [];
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
      care = careJobs(data, settings, slot, now);
      if (settings.daily_enabled) jobs.set(`daily|${slot.date}`, 'daily');
      if (settings.weekly_enabled && slot.weekday === 'Mon') jobs.set(`weekly|${slot.date}`, 'weekly');
      if (settings.monthly_enabled && slot.date.endsWith('-01')) jobs.set(`monthly|${slot.date}`, 'monthly');
      if (settings.yearly_enabled && slot.date.endsWith('-01-01')) jobs.set(`yearly|${slot.date}`, 'yearly');
    }
  }
  return [...[...jobs].map(([key, kind]) => ({ key, kind })), ...care];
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

import { validMovement, type MovementHistory } from './movement.ts';
export type Tab = 'today' | 'medications' | 'journal' | 'reports' | 'profile';
export type DoseStatus = 'taken' | 'skipped';
export interface Profile {
  name: string; condition: string; sleepGoal: number; bedtime: string;
  emergencyName: string; emergencyPhone: string; emergencyNumber: string;
  carePlan: string; nextAppointment: string; timezone: string;
}
export interface Medication {
  id: string; name: string; dose: string; times: string[];
  startDate: string; archivedAt?: string;
  stock?: { count: number; perDose: number; updatedAt: string };
}
export interface CheckIn {
  date: string; sleep: number | null; mood: number; stress: number;
  exercise: number; notes: string; seizureFree: boolean;
  symptoms?: string[];
}
export interface Seizure {
  id: string; occurredAt: string; duration: number | null; kind: string; notes: string;
  contexts?: string[]; state?: string;
}
export interface Location { name: string; latitude: number; longitude: number; updatedAt: string; }
export interface AppData {
  movement?: MovementHistory;
  version: 1; profile: Profile; medications: Medication[];
  doses: Record<string, { status: DoseStatus; recordedAt: string }>;
  checkIns: CheckIn[]; seizures: Seizure[]; location: Location | null;
}
export const STORAGE_KEY = 'suckhoe:health:v1';
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return localDate(d);
}
export const id = () => crypto.randomUUID();
export function emptyData(): AppData {
  return { version: 1, profile: { name: '', condition: 'Động kinh', sleepGoal: 8, bedtime: '22:00',
    emergencyName: '', emergencyPhone: '', emergencyNumber: '', carePlan: '', nextAppointment: '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh' },
    medications: [], doses: {}, checkIns: [], seizures: [], location: null };
}
export function doseKey(medId: string, date: string, time: string) { return `${medId}|${date}|${time}`; }
export function scheduledDoses(data: AppData, date: string) {
  return data.medications.filter(m => m.startDate <= date).flatMap(m => m.times.map(time => ({
    medication: m, time, key: doseKey(m.id, date, time), scheduledAt: new Date(`${date}T${time}:00`),
    log: data.doses[doseKey(m.id, date, time)],
  })).filter(d => !d.medication.archivedAt || d.scheduledAt.getTime() <= new Date(d.medication.archivedAt).getTime()))
    .sort((a, b) => a.time.localeCompare(b.time));
}
export function periodDates(days: number, end = localDate()): string[] {
  return Array.from({ length: days }, (_, i) => shiftDate(end, i - days + 1));
}
export function summarize(data: AppData, days: number, now = new Date()) {
  const dates = periodDates(days, localDate(now));
  const checkIns = data.checkIns.filter(c => dates.includes(c.date));
  const sleeps = checkIns.flatMap(c => c.sleep === null ? [] : [c.sleep]);
  const doses = dates.flatMap(d => scheduledDoses(data, d)).filter(d => d.scheduledAt <= now);
  const taken = doses.filter(d => d.log?.status === 'taken').length;
  const skipped = doses.filter(d => d.log?.status === 'skipped').length;
  const seizures = data.seizures.filter(s => dates.includes(localDate(new Date(s.occurredAt))));
  return { dates, checkIns, seizures, taken, skipped, unconfirmed: doses.length - taken - skipped,
    scheduled: doses.length, adherence: doses.length ? Math.round(taken / doses.length * 100) : null,
    averageSleep: sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null,
    sleepDays: sleeps.length, recordedDays: new Set(checkIns.map(c => c.date)).size };
}
export function dailyGuidance(data: AppData, date = localDate()) {
  const today = data.checkIns.find(c => c.date === date);
  const items: { title: string; text: string; type: 'sleep' | 'medicine' | 'activity' }[] = [];
  if (today?.sleep !== null && today?.sleep !== undefined && today.sleep < data.profile.sleepGoal)
    items.push({ type: 'sleep', title: 'Dành thêm một chút thời gian nghỉ ngơi', text: `Bạn ghi nhận ngủ ${today.sleep} giờ, thấp hơn mục tiêu ${data.profile.sleepGoal} giờ. Hãy ưu tiên giờ ngủ đều đặn tối nay.` });
  else items.push({ type: 'sleep', title: 'Giữ một nhịp ngủ đều đặn', text: `Chuẩn bị thư giãn trước giờ ngủ ${data.profile.bedtime}. Ghi lại giấc ngủ để hiểu cơ thể hơn.` });
  items.push(data.medications.some(m => !m.archivedAt)
    ? { type: 'medicine', title: 'Dùng thuốc theo đơn hiện tại', text: 'Xem lịch thuốc và xác nhận sau khi dùng. Nếu bỏ liều, xem hướng dẫn riêng từ bác sĩ hoặc dược sĩ; không tự tăng liều.' }
    : { type: 'medicine', title: 'Tạo lịch thuốc của riêng bạn', text: 'Nhập tên thuốc, liều và giờ dùng theo đơn hiện tại để bắt đầu theo dõi.' });
  items.push({ type: 'activity', title: 'Chọn một hoạt động vừa sức', text: 'Nếu phù hợp kế hoạch của bác sĩ, dành thời gian vận động nhẹ ở nơi an toàn. Điều chỉnh theo sức khỏe và thời tiết hôm nay.' });
  return items;
}
export function demoData(): AppData {
  const d = emptyData(), today = localDate();
  d.profile.name = 'Minh An';
  const med: Medication = { id: 'demo-med', name: 'Thuốc theo đơn (minh họa)', dose: 'Liều theo đơn', times: ['07:30', '19:30'], startDate: shiftDate(today, -35) };
  d.medications = [med];
  for (let i = 13; i >= 0; i--) {
    const date = shiftDate(today, -i);
    d.checkIns.push({ date, sleep: [7, 7.5, 6.5, 8, 7.5, 8, 7][i % 7], mood: 4, stress: 2, exercise: 20, notes: '', seizureFree: i !== 9 });
    for (const time of med.times) if (new Date(`${date}T${time}:00`) <= new Date() && i !== 5)
      d.doses[doseKey(med.id, date, time)] = { status: 'taken', recordedAt: new Date(`${date}T${time}:00`).toISOString() };
  }
  d.seizures = [{ id: 'demo-seizure', occurredAt: new Date(`${shiftDate(today, -9)}T10:15:00`).toISOString(), duration: 1, kind: 'Chưa phân loại', notes: 'Dữ liệu minh họa, không phải hồ sơ thật.' }];
  return d;
}
export function isAppData(raw: unknown): raw is AppData {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as AppData;
  const str = (v: unknown) => typeof v === 'string';
  const labels = (v: unknown) => v === undefined || (Array.isArray(v) && v.every(str));
  const stock = (s: Medication['stock']) => s === undefined || (!!s && Number.isFinite(s.count) && s.count >= 0 && Number.isFinite(s.perDose) && s.perDose > 0 && Number.isFinite(Date.parse(s.updatedAt)));
  return d.version === 1 && (d.movement === undefined || validMovement(d.movement)) && !!d.profile && str(d.profile.name) && str(d.profile.condition)
    && typeof d.profile.sleepGoal === 'number' && d.profile.sleepGoal >= 1 && d.profile.sleepGoal <= 16
    && str(d.profile.timezone) && str(d.profile.bedtime) && str(d.profile.emergencyNumber)
    && str(d.profile.emergencyName) && str(d.profile.emergencyPhone) && str(d.profile.carePlan) && str(d.profile.nextAppointment)
    && Array.isArray(d.medications) && d.medications.every(m => str(m.id) && str(m.name) && str(m.dose) && /^\d{4}-\d{2}-\d{2}$/.test(m.startDate) && Array.isArray(m.times) && m.times.every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) && stock(m.stock))
    && !!d.doses && typeof d.doses === 'object' && !Array.isArray(d.doses) && Object.values(d.doses).every(l => !!l && ['taken', 'skipped'].includes(l.status) && str(l.recordedAt))
    && Array.isArray(d.checkIns) && d.checkIns.every(c => str(c.date) && (c.sleep === null || (Number.isFinite(c.sleep) && c.sleep >= 0 && c.sleep <= 24)) && Number.isFinite(c.mood) && Number.isFinite(c.stress) && Number.isFinite(c.exercise) && str(c.notes) && typeof c.seizureFree === 'boolean' && labels(c.symptoms))
    && Array.isArray(d.seizures) && d.seizures.every(s => str(s.id) && Number.isFinite(Date.parse(s.occurredAt)) && (s.duration === null || (Number.isFinite(s.duration) && s.duration >= 0)) && str(s.kind) && str(s.notes) && labels(s.contexts) && (s.state === undefined || str(s.state)))
    && (d.location === null || (!!d.location && str(d.location.name) && str(d.location.updatedAt) && Number.isFinite(d.location.latitude) && Number.isFinite(d.location.longitude) && Math.abs(d.location.latitude) <= 90 && Math.abs(d.location.longitude) <= 180));
}
export function download(filename: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function reportCsv(data: AppData, days: number) {
  const quote = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const rows: unknown[][] = [['Ngày', 'Giờ ngủ', 'Tâm trạng /5', 'Căng thẳng /5', 'Vận động (phút)', 'Cơn / dấu hiệu đã ghi', 'Đã uống', 'Đã bỏ', 'Chưa xác nhận (đã đến giờ)', 'Bước chân', 'Nguồn bước', 'Đi bộ + chạy (km)', 'Nguồn quãng đường', 'Buổi đi bộ (phút)', 'Nguồn buổi đi bộ', 'Khó chịu đã ghi', 'Bối cảnh ghi cùng cơn']];
  for (const date of periodDates(days)) {
    const c = data.checkIns.find(c => c.date === date);
    const doses = scheduledDoses(data, date).filter(d => d.scheduledAt <= new Date());
    const activity = data.movement?.[date];
    rows.push([date, c?.sleep, c?.mood, c?.stress, c?.exercise, data.seizures.filter(s => localDate(new Date(s.occurredAt)) === date).length,
      doses.filter(d => d.log?.status === 'taken').length, doses.filter(d => d.log?.status === 'skipped').length, doses.filter(d => !d.log).length,
      activity?.steps?.value, activity?.steps?.source, activity?.distanceKm?.value, activity?.distanceKm?.source, activity?.walkingMinutes?.value, activity?.walkingMinutes?.source, c?.symptoms?.join('; '),
      [...new Set(data.seizures.filter(s => localDate(new Date(s.occurredAt)) === date).flatMap(s => s.contexts ?? []))].join('; ')]);
  }
  return '\uFEFF' + rows.map(row => row.map(quote).join(',')).join('\r\n');
}

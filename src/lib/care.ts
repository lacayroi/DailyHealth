import type { AppData, Medication } from './model.ts';

export const SEIZURE_CONTEXTS = ['Quên hoặc trễ thuốc', 'Đổi thuốc gần đây', 'Thiếu ngủ', 'Căng thẳng', 'Đang ốm hoặc sốt', 'Uống rượu bia', 'Bỏ bữa', 'Ánh sáng nhấp nháy', 'Kỳ kinh nguyệt'];
export const SEIZURE_STATES = ['Đang thức', 'Đang ngủ', 'Vừa thức dậy'];
export const RASH = 'Phát ban';
export const SYMPTOMS = ['Chóng mặt', 'Buồn ngủ', 'Đau đầu', 'Buồn nôn', 'Run tay', 'Nhìn mờ', 'Khó tập trung', RASH];
export const EMERGENCY_SECONDS = 5 * 60;

/** Remaining units, counted down only by doses confirmed after the user last counted them. */
export function stockStatus(data: AppData, medication: Medication) {
  const stock = medication.stock;
  if (!stock) return null;
  const since = Date.parse(stock.updatedAt);
  const taken = Object.entries(data.doses).filter(([key, log]) => key.startsWith(`${medication.id}|`) && log.status === 'taken' && Date.parse(log.recordedAt) > since).length;
  const remaining = Math.max(0, Math.round((stock.count - taken * stock.perDose) * 100) / 100);
  const days = Math.floor(remaining / (stock.perDose * medication.times.length) + 1e-9);
  return { remaining, days, low: days <= 7 };
}
export function lowStock(data: AppData) {
  return data.medications.filter(m => !m.archivedAt).flatMap(medication => {
    const status = stockStatus(data, medication);
    return status?.low ? [{ medication, ...status }] : [];
  });
}
/** Days until the appointment when it is today or within a week. */
export function appointmentSoon(date: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  return days >= 0 && days <= 7 ? days : null;
}
export function tally(lists: (string[] | undefined)[]) {
  const counts = new Map<string, number>();
  for (const item of lists.flatMap(list => [...new Set(list ?? [])])) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'));
}
export function elapsedLabel(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

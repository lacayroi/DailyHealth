import { describe, expect, it } from 'vitest';
import { appointmentSoon, elapsedLabel, lowStock, stockStatus, tally } from '../src/lib/care';
import { emptyData, isAppData, localDate, reportCsv, type AppData } from '../src/lib/model';

const withStock = (count: number, perDose = 1): AppData => ({ ...emptyData(), medications: [{ id: 'm', name: 'x', dose: 'x', times: ['07:00', '19:00'], startDate: '2026-12-01', stock: { count, perDose, updatedAt: '2026-12-20T00:00:00Z' } }] });
describe('medicine stock', () => {
  it('counts down only confirmed doses recorded after the last count', () => {
    const d = withStock(20);
    d.doses = { 'm|2026-12-19|07:00': { status: 'taken', recordedAt: '2026-12-19T00:00:00Z' }, 'm|2026-12-20|07:00': { status: 'taken', recordedAt: '2026-12-20T01:00:00Z' },
      'm|2026-12-20|19:00': { status: 'skipped', recordedAt: '2026-12-20T12:00:00Z' }, 'm2|2026-12-20|19:00': { status: 'taken', recordedAt: '2026-12-20T12:00:00Z' } };
    expect(stockStatus(d, d.medications[0])).toEqual({ remaining: 19, days: 9, low: false });
  });
  it('warns at seven days, handles half tablets and ignores stopped or untracked medicines', () => {
    expect(lowStock(withStock(16))).toHaveLength(0); expect(lowStock(withStock(15))[0].days).toBe(7);
    expect(lowStock(withStock(7.5, 0.5))[0].days).toBe(7);
    const d = withStock(1); d.medications[0].archivedAt = '2026-12-21T00:00:00Z'; expect(lowStock(d)).toEqual([]);
    expect(stockStatus(d, { ...d.medications[0], stock: undefined })).toBeNull();
  });
});
describe('visits, timer and summaries', () => {
  it('reminds from a week before until the day itself', () => {
    expect(['2027-01-03', '2027-01-02', '2026-12-26', '2026-12-25', ''].map(d => appointmentSoon(d, '2026-12-26'))).toEqual([null, 7, 0, null, null]);
  });
  it('formats time and counts each entry once', () => {
    expect(elapsedLabel(299)).toBe('04:59'); expect(elapsedLabel(300)).toBe('05:00');
    expect(tally([['A', 'A'], ['B'], undefined, ['B']])).toEqual([['B', 2], ['A', 1]]);
  });
  it('exports the new fields and rejects malformed ones in backups', () => {
    const d = withStock(10);
    d.checkIns = [{ date: localDate(), sleep: 7, mood: 3, stress: 2, exercise: 0, notes: '', seizureFree: false, symptoms: ['Chóng mặt', 'Run tay'] }];
    d.seizures = [{ id: 's', occurredAt: new Date().toISOString(), duration: 1, kind: 'x', notes: '', contexts: ['Thiếu ngủ'] }];
    expect(isAppData(JSON.parse(JSON.stringify(d)))).toBe(true);
    expect(reportCsv(d, 7)).toContain('"Chóng mặt; Run tay","Thiếu ngủ"');
    expect(isAppData(withStock(10, 0))).toBe(false);
    expect(isAppData({ ...d, seizures: [{ ...d.seizures[0], contexts: 'Thiếu ngủ' }] })).toBe(false);
  });
});

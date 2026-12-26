import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bulletin, environmentTips, hourlyForecast, locationUsable, outdoorHour, SHARED_LOCATION, wakingHours, type HourForecast } from '../src/lib/environment';
import { environmentDue } from '../supabase/functions/_shared/schedule';

const day = (date: string, change: Partial<HourForecast> = {}): HourForecast[] => Array.from({ length: 24 }, (_, i) => ({
  time: `${date}T${String(i).padStart(2, '0')}:00`, temperature: 25, feelsLike: 25, humidity: 65, rainChance: 5, code: 1, uv: 3, gust: 15, aqi: 45, ...change }));
const ids = (change: Partial<HourForecast>) => environmentTips(day('2026-12-26', change)).map(t => t.id);

describe('weather advice', () => {
  it('stays quiet on a mild day and when data is missing', () => {
    expect(ids({})).toEqual([]);
    expect(ids({ feelsLike: null, humidity: null, rainChance: null, code: null, uv: null, gust: null, aqi: null })).toEqual([]);
    expect(outdoorHour(day('2026-12-26', { aqi: null }))).toBeNull();
  });
  it('covers cold, mask, rain, heat, UV and storm at their limits', () => {
    expect(ids({ feelsLike: 18 })).toEqual([]);
    expect(ids({ feelsLike: 17 })).toEqual(['cold']); expect(ids({ feelsLike: 10 })).toEqual(['cold-severe']);
    expect(ids({ aqi: 100 })).toEqual([]); expect(ids({ aqi: 101 })).toEqual(['air']); expect(ids({ aqi: 151 })).toEqual(['air-bad']);
    expect(ids({ feelsLike: 35 })).toEqual(['heat']); expect(ids({ uv: 6 })).toEqual(['uv']);
    expect(ids({ rainChance: 50 })).toEqual(['rain']); expect(ids({ code: 95 })).toEqual(['storm', 'rain']);
  });
  it('recommends a mask for gloomy days only when the air is actually poor', () => {
    expect(ids({ code: 3 })).toEqual(['gloomy']); expect(ids({ code: 3, aqi: 130 })).toEqual(['air', 'gloomy']);
  });
  it('ignores hours that already passed', () => {
    const hours = day('2026-12-26'); hours[7].rainChance = 90;
    expect(environmentTips(wakingHours(hours, '2026-12-26', '2026-12-26T07:45')).map(t => t.id)).toEqual(['rain']);
    expect(environmentTips(wakingHours(hours, '2026-12-26', '2026-12-26T08:00'))).toEqual([]);
  });
  it('picks an outdoor hour or reports that none is suitable', () => {
    const hours = day('2026-12-26', { aqi: 160 }); hours[16].aqi = 60;
    expect(outdoorHour(hours)).toEqual({ time: '16:00' });
    expect(outdoorHour(day('2026-12-26', { aqi: 160 }))).toEqual({ time: null });
  });
  it('aligns air quality by timestamp, not array position', () => {
    const hours = hourlyForecast({ hourly: { time: ['2026-12-26T10:00', '2026-12-26T11:00'], temperature_2m: [20, 21] } }, { hourly: { time: ['2026-12-26T11:00'], us_aqi: [120] } });
    expect(hours.map(h => h.aqi)).toEqual([null, 120]);
  });
});
describe('daily weather push', () => {
  it('describes tomorrow in the evening, across a year boundary', () => {
    const hours = [...day('2026-12-31'), ...day('2027-01-01', { feelsLike: 9 })];
    expect(bulletin(hours, '2026-12-31T07:00')).toEqual({ day: 'today', tips: [] });
    expect(bulletin(hours, '2026-12-31T19:00')).toEqual({ day: 'tomorrow', tips: ['cold-severe'] });
  });
  it('keeps reminding for a chosen city but expires a shared position', () => {
    const now = new Date('2026-12-26T00:00:00Z'), updatedAt = '2026-12-01T00:00:00Z';
    expect(locationUsable({ name: 'Hà Nội', updatedAt }, now)).toBe(true);
    expect(locationUsable({ name: SHARED_LOCATION, updatedAt }, now)).toBe(false);
  });
  it('is due only at the chosen local time', () => {
    expect(environmentDue('Asia/Ho_Chi_Minh', '07:00:00', new Date('2026-12-26T00:05:00Z'))).toBe('2026-12-26');
    expect(environmentDue('Asia/Ho_Chi_Minh', '07:00:00', new Date('2026-12-26T00:06:00Z'))).toBeNull();
  });
  it('has a fixed notification text for every tip', () => {
    const source = readFileSync('src/lib/environment.ts', 'utf8');
    const all = [...source.matchAll(/add\('([a-z-]+)'/g)].map(m => m[1]).sort();
    expect(Object.keys(JSON.parse(readFileSync('src/lib/pushTips.json', 'utf8'))).sort()).toEqual(all);
  });
});

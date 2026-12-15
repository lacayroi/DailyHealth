import type { Location } from './model';
export interface Weather {
  temperature: number; feelsLike: number; humidity: number; code: number;
  high: number; low: number; uv: number; aqi: number | null; pm25: number | null;
  fetchedAt: string; sourceTime: string;
  hours: { time: string; temperature: number }[];
}
export const CITIES = [
  { name: 'TP. Hồ Chí Minh', latitude: 10.7769, longitude: 106.7009 },
  { name: 'Hà Nội', latitude: 21.0285, longitude: 105.8542 },
  { name: 'Đà Nẵng', latitude: 16.0544, longitude: 108.2022 },
  { name: 'Huế', latitude: 16.4637, longitude: 107.5909 },
  { name: 'Cần Thơ', latitude: 10.0452, longitude: 105.7469 },
  { name: 'Hải Phòng', latitude: 20.8449, longitude: 106.6881 },
  { name: 'Đà Lạt', latitude: 11.9404, longitude: 108.4583 },
  { name: 'Vinh', latitude: 18.6796, longitude: 105.6813 },
];
export async function fetchWeather(location: Location, signal?: AbortSignal): Promise<Weather> {
  const params = new URLSearchParams({ latitude: String(location.latitude), longitude: String(location.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code',
    hourly: 'temperature_2m', daily: 'temperature_2m_max,temperature_2m_min,uv_index_max', timezone: 'auto', forecast_days: '2' });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
  if (!response.ok) throw new Error('Chưa tải được thời tiết. Vui lòng thử lại sau.');
  const w = await response.json();
  if (!Number.isFinite(w.current?.temperature_2m) || !Array.isArray(w.hourly?.time)) throw new Error('Dữ liệu thời tiết chưa đầy đủ.');
  let aqi: number | null = null, pm25: number | null = null;
  try {
    const air = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${location.latitude}&longitude=${location.longitude}&current=us_aqi,pm2_5&timezone=auto`, { signal });
    if (air.ok) { const a = await air.json(); aqi = Number.isFinite(a.current?.us_aqi) ? a.current.us_aqi : null; pm25 = Number.isFinite(a.current?.pm2_5) ? a.current.pm2_5 : null; }
  } catch (e) { if (signal?.aborted) throw e; }
  const hours = w.hourly.time.map((time: string, i: number) => ({ time, temperature: w.hourly.temperature_2m[i] }))
    .filter((h: { time: string }) => h.time >= w.current.time.slice(0, 13)).slice(0, 6);
  return { temperature: w.current.temperature_2m, feelsLike: w.current.apparent_temperature,
    humidity: w.current.relative_humidity_2m, code: w.current.weather_code,
    high: w.daily.temperature_2m_max[0], low: w.daily.temperature_2m_min[0], uv: w.daily.uv_index_max[0],
    aqi, pm25, fetchedAt: new Date().toISOString(), sourceTime: w.current.time, hours };
}
export function weatherLabel(code: number) {
  return code === 0 ? 'Trời quang' : code < 4 ? 'Có mây' : code < 50 ? 'Sương mù' : code < 70 ? 'Có mưa' : code < 80 ? 'Có tuyết' : code < 95 ? 'Mưa rào' : 'Có dông';
}
export function airLabel(aqi: number | null) {
  return aqi === null ? 'Chưa có dữ liệu' : aqi <= 50 ? 'Tốt' : aqi <= 100 ? 'Trung bình' : aqi <= 150 ? 'Kém với nhóm nhạy cảm' : aqi <= 200 ? 'Không tốt' : aqi <= 300 ? 'Rất không tốt' : 'Nguy hại';
}

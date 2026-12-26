// Shared by the PWA and the daily-digest Edge Function. Keep it free of browser APIs and value imports.
// Thresholds are everyday-convenience cut-offs, not medical ones. Missing data never produces a tip.
export interface HourForecast {
  time: string; temperature: number | null; feelsLike: number | null; humidity: number | null;
  rainChance: number | null; code: number | null; uv: number | null; gust: number | null; aqi: number | null;
}
export type TipId = 'storm' | 'air-bad' | 'cold-severe' | 'heat' | 'air' | 'cold' | 'rain' | 'uv' | 'swing' | 'damp' | 'dry' | 'gloomy';
export interface EnvironmentTip { id: TipId; title: string; text: string; important: boolean; }
export const SHARED_LOCATION = 'Vị trí đã chia sẻ';

type Coordinates = { latitude: number; longitude: number };
export function forecastUrl({ latitude, longitude }: Coordinates) {
  return `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: String(latitude), longitude: String(longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code',
    hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code,uv_index,wind_gusts_10m',
    daily: 'temperature_2m_max,temperature_2m_min,uv_index_max', timezone: 'auto', forecast_days: '2' })}`;
}
export function airUrl({ latitude, longitude }: Coordinates) {
  return `https://air-quality-api.open-meteo.com/v1/air-quality?${new URLSearchParams({ latitude: String(latitude), longitude: String(longitude),
    current: 'us_aqi,pm2_5', hourly: 'us_aqi', timezone: 'auto', forecast_days: '2' })}`;
}
type Hourly = { time?: string[] } & Record<string, unknown>;
export function hourlyForecast(weather: { hourly?: Hourly } | null, air: { hourly?: Hourly } | null): HourForecast[] {
  const at = (source: Hourly | undefined, key: string, i: number) => {
    const values = source?.[key], value: unknown = Array.isArray(values) && i >= 0 ? values[i] : null;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const w = weather?.hourly, a = air?.hourly;
  return (w?.time ?? []).map((time, i) => ({
    time, temperature: at(w, 'temperature_2m', i), feelsLike: at(w, 'apparent_temperature', i), humidity: at(w, 'relative_humidity_2m', i),
    rainChance: at(w, 'precipitation_probability', i), code: at(w, 'weather_code', i), uv: at(w, 'uv_index', i),
    gust: at(w, 'wind_gusts_10m', i), aqi: at(a, 'us_aqi', a?.time?.indexOf(time) ?? -1),
  }));
}
/** Hours people are usually up (05:00–22:00). `from` keeps only what is still ahead. */
export function wakingHours(hours: HourForecast[], date: string, from = '') {
  return hours.filter(h => h.time.startsWith(date) && h.time.slice(11, 13) >= '05' && h.time.slice(11, 13) <= '22' && h.time.slice(0, 13) >= from.slice(0, 13));
}
export function nextDate(date: string) {
  const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10);
}
const known = (values: (number | null)[]) => values.filter((v): v is number => v !== null);
const highest = (values: (number | null)[]) => { const v = known(values); return v.length ? Math.max(...v) : null; };
const lowest = (values: (number | null)[]) => { const v = known(values); return v.length ? Math.min(...v) : null; };
const average = (values: (number | null)[]) => { const v = known(values); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const clock = (h: HourForecast) => h.time.slice(11, 16);
const isStorm = (h: HourForecast) => (h.code ?? 0) >= 95 || (h.gust ?? 0) >= 60;
const isRain = (h: HourForecast) => (h.rainChance ?? 0) >= 50 || (h.code !== null && ((h.code >= 51 && h.code <= 67) || (h.code >= 80 && h.code <= 82) || h.code >= 95));

/** Most important first. */
export function environmentTips(hours: HourForecast[]): EnvironmentTip[] {
  const tips: EnvironmentTip[] = [];
  const add = (id: TipId, title: string, text: string, important = false) => tips.push({ id, title, text, important });
  const cold = lowest(hours.map(h => h.feelsLike)), hot = highest(hours.map(h => h.feelsLike));
  const air = highest(hours.map(h => h.aqi)), uv = highest(hours.map(h => h.uv)), humidity = average(hours.map(h => h.humidity));
  const storm = hours.find(isStorm), rain = hours.find(isRain);
  const cloudy = hours.filter(h => h.time.slice(11, 13) >= '07' && h.time.slice(11, 13) <= '16');

  if (storm) add('storm', 'Có thể có dông hoặc gió mạnh', `Từ khoảng ${clock(storm)}. Hạn chế ra ngoài lúc đó, tránh trú dưới cây to và biển quảng cáo.`, true);
  if (air !== null && air > 150) add('air-bad', 'Không khí xấu, nhớ đeo khẩu trang', `US AQI có thể lên ${Math.round(air)}. Hạn chế ở ngoài lâu, đóng cửa sổ. Khi ra đường, đeo khẩu trang lọc bụi mịn (N95, KF94) ôm khít mặt; khẩu trang vải ít tác dụng. Nếu có bệnh tim, phổi, hãy hỏi bác sĩ trước khi dùng N95.`, true);
  if (cold !== null && cold <= 10) add('cold-severe', 'Trời rét, giữ ấm kỹ', `Cảm giác lạnh xuống ${Math.round(cold)}°. Giữ ấm đầu, cổ, ngực, tay và chân; hạn chế ra ngoài sáng sớm và tối muộn. Không đốt than sưởi trong phòng kín.`, true);
  if (hot !== null && hot >= 35) add('heat', 'Trời nóng, uống đủ nước', `Cảm giác nóng tới ${Math.round(hot)}°. Ở nơi mát, tránh gắng sức ngoài trời lúc nóng và nghỉ ngay nếu thấy mệt.`, true);
  if (air !== null && air > 100 && air <= 150) add('air', 'Không khí kém, nên đeo khẩu trang', `US AQI có thể lên ${Math.round(air)}. Cân nhắc khẩu trang lọc bụi mịn khi ra đường. Người lớn tuổi, trẻ em, người có bệnh tim, phổi nên giảm vận động mạnh ngoài trời.`);
  if (cold !== null && cold > 10 && cold <= 17) add('cold', 'Trời lạnh, nhớ giữ ấm', `Cảm giác lạnh xuống ${Math.round(cold)}°. Mặc thêm áo, giữ ấm cổ và bàn chân khi ra ngoài.`);
  if (rain) add('rain', 'Mang ô hoặc áo mưa', `Có thể mưa từ khoảng ${clock(rain)}. Đường trơn, đi lại chậm hơn một chút.`);
  if (uv !== null && uv >= 6) add('uv', 'Nắng gắt, che chắn khi ra ngoài', `UV có thể lên ${Math.round(uv)}. Đội mũ, mặc áo dài tay, dùng kem chống nắng và tránh nắng quanh buổi trưa.`);
  if (cold !== null && hot !== null && hot - cold >= 10) add('swing', 'Nhiệt độ thay đổi nhiều', `Cảm giác từ ${Math.round(cold)}° đến ${Math.round(hot)}°. Mặc nhiều lớp để dễ cởi bớt hoặc mặc thêm.`);
  if (humidity !== null && humidity >= 92) add('damp', 'Trời ẩm, coi chừng sàn trơn', 'Đóng cửa khi trời nồm, lau khô sàn và giữ quần áo, chăn gối khô ráo.');
  if (humidity !== null && humidity <= 40) add('dry', 'Không khí khô', 'Uống nước đều trong ngày và dưỡng ẩm da, môi nếu thấy khô.');
  if (cloudy.length >= 3 && cloudy.every(h => h.code === 3 || h.code === 45 || h.code === 48)) add('gloomy', 'Trời âm u cả ngày', 'Bật đèn cho sáng phòng, vận động nhẹ và giữ giờ ngủ đều.');
  return tips;
}
/** null = not enough data; time null = no comfortable hour left. */
export function outdoorHour(hours: HourForecast[]): { time: string | null } | null {
  const complete = hours.filter(h => h.time.slice(11, 13) <= '20' && h.aqi !== null && h.feelsLike !== null && h.rainChance !== null && h.uv !== null);
  if (!complete.length) return null;
  const score = (h: HourForecast) => Math.abs(h.feelsLike! - 24) + h.aqi! / 10 + h.uv! * 1.5 + h.rainChance! / 10;
  const good = complete.filter(h => h.aqi! <= 100 && h.feelsLike! >= 12 && h.feelsLike! <= 33 && h.uv! < 6 && !isRain(h) && !isStorm(h));
  return { time: good.length ? clock(good.reduce((best, h) => score(h) < score(best) ? h : best)) : null };
}
/** A chosen city stays valid. A shared GPS position expires, because the person may have moved. */
export function locationUsable(location: { name: string; updatedAt: string }, now: Date) {
  return location.name !== SHARED_LOCATION || now.getTime() - Date.parse(location.updatedAt) <= 48 * 3600000;
}
/** An evening bulletin is about tomorrow. */
export function bulletin(hours: HourForecast[], localNow: string) {
  const tomorrow = localNow.slice(11, 13) >= '18', date = localNow.slice(0, 10);
  const tips = environmentTips(tomorrow ? wakingHours(hours, nextDate(date)) : wakingHours(hours, date, localNow));
  return { day: tomorrow ? 'tomorrow' as const : 'today' as const, tips: tips.slice(0, 3).map(t => t.id) };
}

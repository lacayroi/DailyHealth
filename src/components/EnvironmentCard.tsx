import { Bell, CloudLightning, CloudRain, Cloudy, Droplets, MapPin, Snowflake, Sun, Thermometer, Wind, type LucideIcon } from 'lucide-react';
import { environmentTips, nextDate, wakingHours, type TipId } from '../lib/environment';
import type { Weather } from '../lib/weather';

const ICONS: Record<TipId, [LucideIcon, string]> = {
  storm: [CloudLightning, 'peach'], 'air-bad': [Wind, 'peach'], 'cold-severe': [Snowflake, 'blue'], heat: [Sun, 'peach'],
  air: [Wind, 'lavender'], cold: [Snowflake, 'blue'], rain: [CloudRain, 'blue'], uv: [Sun, 'peach'],
  swing: [Thermometer, 'lavender'], damp: [Droplets, 'blue'], dry: [Droplets, 'peach'], gloomy: [Cloudy, 'lavender'],
};
export default function EnvironmentCard({ weather, hasLocation, chooseLocation, openReminders }: { weather: Weather | null; hasLocation: boolean; chooseLocation: () => void; openReminders: () => void }) {
  if (!hasLocation) return <section className="card environment-card environment-setup"><span className="icon-tile blue"><MapPin size={20} /></span><p>Chọn nơi bạn ở để được nhắc giữ ấm, đeo khẩu trang hay mang ô mỗi ngày.</p><button className="btn soft" onClick={chooseLocation}>Chọn nơi ở</button></section>;
  if (!weather?.forecast.length) return null;
  const date = weather.sourceTime.slice(0, 10);
  const today = environmentTips(wakingHours(weather.forecast, date, weather.sourceTime));
  const tomorrow = environmentTips(wakingHours(weather.forecast, nextDate(date)));
  const airKnown = weather.forecast.some(h => h.aqi !== null);
  return <section className="card environment-card" aria-labelledby="environment-title">
    <div className="card-heading"><h2 id="environment-title">Thời tiết nhắc bạn</h2><button className="text-btn" onClick={openReminders}><Bell size={15} />Nhắc mỗi ngày</button></div>
    {today.length ? <ul className="environment-tips">{today.map(tip => { const [Icon, tone] = ICONS[tip.id]; return <li key={tip.id}><span className={`icon-tile ${tone}`}><Icon size={20} /></span><div><h3>{tip.title}</h3><p>{tip.text}</p></div></li>; })}</ul>
      : <p className="muted">Từ giờ đến tối chưa thấy điều gì cần chuẩn bị thêm.</p>}
    {!airKnown && <p className="source">Chưa có dữ liệu chất lượng không khí nên chưa thể nhắc về khẩu trang.</p>}
    {tomorrow.length > 0 && <p className="environment-tomorrow"><strong>Ngày mai:</strong> {tomorrow.slice(0, 3).map(t => t.title.charAt(0).toLowerCase() + t.title.slice(1)).join('; ')}.</p>}
  </section>;
}

import { useMemo, useState } from 'react';
import { ChartNoAxesCombined } from 'lucide-react';
import { shiftDate, type AppData } from '../lib/model';
import { periodReview } from '../lib/periodReview';

const format = (n: number, unit: string) => n.toLocaleString('vi-VN', { maximumFractionDigits: unit === 'bước' ? 0 : 1 });
function trend(change: number | null, unit: string) {
  if (change === null) return 'Chưa đủ ngày để so sánh.';
  const delta = format(Math.abs(change), unit);
  if (delta === '0') return 'Trung bình tương đương kỳ trước.';
  return (change > 0 ? 'Tăng ' : 'Giảm ') + delta + ' ' + unit + '/ngày so với kỳ trước.';
}
const fullDate = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('vi-VN');

export default function PeriodReview({ data, days, today }: { data: AppData; days: number; today: string }) {
  const latest = shiftDate(today, -1);
  const [selected, setSelected] = useState('');
  const end = selected && selected < latest ? selected : latest;
  const { measures, currentDates, previousDates, sleepGoalDays } = useMemo(() => periodReview(data, days, end), [data, days, end]);
  const available = measures.filter(m => m.current.count || m.previous.count);
  return <section className="card period-review">
    <div className="card-heading"><h2><ChartNoAxesCombined size={19} />Đánh giá {days} ngày đã qua</h2></div>
    <label className="walking-date">Kết thúc kỳ đánh giá <input type="date" value={end} max={latest} onChange={e => setSelected(e.target.value)} /></label>
    <p className="muted">Từ {fullDate(currentDates[0])} đến {fullDate(end)}, so với {fullDate(previousDates[0])} đến {fullDate(previousDates[days - 1])}.</p>
    {available.length ? <>
      <dl className="review-list">{available.map(m => {
        return <div key={m.label}><dt>{m.label}</dt>
          <dd>{m.current.mean === null ? 'Chưa có số liệu kỳ này' : format(m.current.mean, m.unit) + ' ' + m.unit + '/ngày đã ghi'}</dd>
          <dd className="muted">{trend(m.change, m.unit)}</dd>
          {m.unit === 'giờ' && m.current.count > 0 && <dd className="muted">Đạt mục tiêu ngủ {data.profile.sleepGoal} giờ trong {sleepGoalDays}/{m.current.count} ngày đã ghi.</dd>}
          <dd className="source">Có dữ liệu {m.current.count}/{days} ngày kỳ này · {m.previous.count}/{days} ngày kỳ trước</dd>
        </div>;
      })}</dl>
      <p className="muted">Trung bình tính trên các ngày có số liệu. Mỗi kỳ cần ít nhất {Math.ceil(days / 2)} ngày có số liệu cho một chỉ số để hiện mức thay đổi.</p>
    </> : <p className="muted">Chưa có số liệu trong hai kỳ này. Hãy nhập vận động từ Apple Health, ghi nhật ký hoặc chọn ngày kết thúc khác.</p>}
  </section>;
}

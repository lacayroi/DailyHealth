import { useEffect, useMemo, useRef, useState } from 'react';
import { Footprints, RefreshCw, Upload } from 'lucide-react';
import type { MovementDay, MovementHistory, MovementMetric } from '../lib/movement';

const labels: Record<MovementMetric, string> = {
  steps: 'Bước chân', distanceKm: 'Đi bộ + chạy (km)', walkingMinutes: 'Buổi đi bộ (phút)',
};
const keys = Object.keys(labels) as MovementMetric[];
const format = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const showDate = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('vi-VN');

function Measurements({ day }: { day?: MovementDay }) {
  return <dl className="walking-values">{keys.map(key => <div key={key}>
    <dt>{labels[key]}</dt><dd>{day?.[key] ? format(day[key].value) : '—'}</dd>
    {day?.[key] && <small>{day[key].source}</small>}
  </div>)}</dl>;
}

export function WalkingActivity({ history, open, automate, review }: { automate: () => void; history?: MovementHistory; open: () => void; review: () => void }) {
  const dates = useMemo(() => Object.keys(history ?? {}).sort(), [history]);
  const [selected, setSelected] = useState('');
  const date = selected || dates.at(-1);
  return <section className="card walking-activity">
    <div className="card-heading"><h2><Footprints size={19} />Vận động của bạn</h2></div>
    {date ? <>
      <label className="walking-date">Ngày xem <input type="date" aria-label="Ngày xem vận động" value={date} min={dates[0]} max={dates.at(-1)} onChange={e => setSelected(e.target.value)} /></label>
      {history?.[date] ? <Measurements day={history[date]} /> : <p className="muted">Chưa có dữ liệu trong ngày này.</p>}
    </> : <p className="muted">Xem bước chân, quãng đường và buổi đi bộ từ iPhone và Garmin Forerunner 55.</p>}
    <button className="btn primary" onClick={automate}><RefreshCw size={16} />Cập nhật tự động</button>
    <button className="btn outlined" onClick={open}><Upload size={16} />Nhập từ Apple Health</button>
    {date && <button className="text-btn activity-review" onClick={review}>Xem đánh giá tuần</button>}
  </section>;
}

export function MovementReport({ history, dates }: { history?: MovementHistory; dates: string[] }) {
  const days = dates.flatMap(date => history?.[date] ?? []);
  if (!days.length) return null;
  return <section className="card movement-report"><div className="card-heading"><h2><Footprints size={19} />Vận động trong kỳ</h2></div>
    <dl className="walking-values">{keys.map(key => {
      const values = days.flatMap(day => day[key]?.value ?? []);
      return <div key={key}><dt>{labels[key]}</dt><dd>{values.length ? format(values.reduce((sum, n) => sum + n, 0)) : '—'}</dd>
        <small>{values.length}/{dates.length} ngày có dữ liệu</small></div>;
    })}</dl>
  </section>;
}

export function ImportActivity({ save }: { save: (history: MovementHistory) => void }) {
  const [preview, setPreview] = useState<MovementHistory>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  function read(file: File) {
    worker.current?.terminate();
    setBusy(true); setPreview(undefined); setError('');
    function finish() { worker.current?.terminate(); worker.current = null; setBusy(false); }
    function failed() { finish(); setError('Chưa đọc được tệp trên thiết bị. Hãy thử lại với tệp XML đã giải nén.'); }
    try {
      const reader = new Worker(new URL('../lib/appleHealth.worker.ts', import.meta.url), { type: 'module' });
      worker.current = reader;
      reader.onmessage = ({ data }) => {
        finish();
        if (data.error) setError(data.error);
        else if (!Object.keys(data.movement).length) setError('Không tìm thấy bước chân, quãng đường hoặc buổi đi bộ từ iPhone hay Garmin trong tệp.');
        else setPreview(data.movement);
      };
      reader.onerror = failed;
      reader.postMessage(file);
    } catch { failed(); }
  }
  const dates = Object.keys(preview ?? {}).sort();
  const last = dates.at(-1);
  return <div className="form-stack">
    <ol className="health-steps">
      <li>Mở Garmin Connect và đồng bộ Forerunner 55. Trong Sức khỏe → ảnh hồ sơ → Ứng dụng và dịch vụ → Connect, cho phép ghi bước chân, quãng đường và bài tập. Mở lại Garmin Connect để đồng bộ.</li>
      <li>Trong Sức khỏe, chạm ảnh hồ sơ → <strong>Xuất tất cả dữ liệu sức khỏe</strong> → Lưu vào Tệp.</li>
      <li>Chọn bản xuất bên dưới. Lặp lại khi muốn cập nhật số liệu mới.</li>
    </ol>
    <p className="muted">Tệp được đọc trên thiết bị. App ưu tiên Garmin cho từng chỉ số trong ngày, dùng iPhone khi thiếu Garmin. Nếu chỉ mang điện thoại một phần ngày, các bước đó có thể thiếu trong tổng Garmin. Chỉ số đã lưu sẽ đi cùng hồ sơ nếu bạn bật đồng bộ.</p>
    <label className="field"><span>Bản xuất Apple Health (.zip hoặc .xml)</span><input type="file" accept=".zip,.xml,application/zip,text/xml,application/xml" onChange={e => {
      const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) read(file);
    }} /></label>
    {busy && <p role="status">Đang đọc dữ liệu vận động…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {last && preview && <div className="import-preview"><h3>{dates.length} ngày có dữ liệu</h3>
      <p>{showDate(dates[0])} – {showDate(last)}</p><p>Ngày gần nhất · {showDate(last)}</p>
      <Measurements day={preview[last]} />
      <p className="muted">Khi lưu, các ngày có trong tệp sẽ được cập nhật; những ngày khác giữ nguyên.</p>
      <button className="btn primary" onClick={() => save(preview)}>Lưu dữ liệu vận động</button>
    </div>}
  </div>;
}

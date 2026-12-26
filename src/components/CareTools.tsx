import { CalendarDays, Check, Pill } from 'lucide-react';
import { appointmentSoon, lowStock, stockStatus, tally } from '../lib/care';
import type { AppData, Medication } from '../lib/model';
import { Field } from './ui';

const amount = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
export function CareNotices({ data, today, openMedications, openReports }: { data: AppData; today: string; openMedications: () => void; openReports: () => void }) {
  const low = lowStock(data), appointment = appointmentSoon(data.profile.nextAppointment, today);
  if (!low.length && appointment === null) return null;
  return <section className="card care-notices" aria-label="Việc cần chuẩn bị">
    {low.map(({ medication, remaining, days }) => <div className="care-notice" key={medication.id}><span className="icon-tile peach"><Pill size={20} /></span><div><h3>{days === 0 ? `${medication.name} sắp hết` : `${medication.name} còn khoảng ${days} ngày`}</h3><p>Còn khoảng {amount(remaining)} viên. Liên hệ nơi kê đơn sớm để không bị gián đoạn thuốc.</p></div><button className="text-btn" onClick={openMedications}>Xem thuốc</button></div>)}
    {appointment !== null && <div className="care-notice"><span className="icon-tile lavender"><CalendarDays size={20} /></span><div><h3>{appointment === 0 ? 'Hôm nay bạn có lịch tái khám' : appointment === 1 ? 'Ngày mai bạn tái khám' : `Còn ${appointment} ngày đến lịch tái khám`}</h3><p>Mang theo đơn thuốc và báo cáo, ghi sẵn câu hỏi cho bác sĩ.</p></div><button className="text-btn" onClick={openReports}>Mở báo cáo</button></div>}
  </section>;
}
export function StockLine({ data, medication, edit }: { data: AppData; medication: Medication; edit: () => void }) {
  const status = stockStatus(data, medication);
  return <p className="stock-line">{status && <span className={status.low ? 'badge peach' : 'badge green'}>Còn khoảng {amount(status.remaining)} viên · {status.days} ngày</span>}<button className="text-btn small" onClick={edit}>{status ? 'Đếm lại' : 'Theo dõi số thuốc còn lại'}</button></p>;
}
export function StockForm({ data, medication, save, stop }: { data: AppData; medication: Medication; save: (stock: NonNullable<Medication['stock']>) => void; stop: () => void }) {
  return <form className="form-stack" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); save({ count: Number(f.get('count')), perDose: Number(f.get('perDose')), updatedAt: new Date().toISOString() }); }}>
    <p className="muted">Đếm số viên bạn đang có. App trừ dần mỗi khi bạn xác nhận “Đã uống” và nhắc khi còn khoảng 7 ngày.</p>
    <div className="form-grid"><Field label="Số viên đang có"><input name="count" type="number" min="0" max="10000" step="0.25" required defaultValue={stockStatus(data, medication)?.remaining} /></Field>
      <Field label="Số viên mỗi lần uống"><input name="perDose" type="number" min="0.25" max="100" step="0.25" required defaultValue={medication.stock?.perDose ?? 1} /></Field></div>
    <p className="source">Liều chưa xác nhận sẽ không được trừ, nên con số có thể cao hơn thực tế. Hãy đếm lại sau mỗi lần mua thuốc.</p>
    <button className="btn primary full-width" type="submit"><Check size={17} />Lưu số thuốc</button>
    {medication.stock && <button className="text-btn danger" type="button" onClick={stop}>Ngừng theo dõi số thuốc</button>}
  </form>;
}
export function ChoiceChips({ name, legend, options, selected = [], onChange }: { name: string; legend: string; options: string[]; selected?: string[]; onChange?: (values: string[]) => void }) {
  return <fieldset className="choice-chips" onChange={e => onChange?.(new FormData(e.currentTarget.form!).getAll(name).map(String))}><legend>{legend}</legend><div>{options.map(option => <label key={option}><input type="checkbox" name={name} value={option} defaultChecked={selected.includes(option)} /><span>{option}</span></label>)}</div></fieldset>;
}
export function CareReport({ checkIns, seizures }: Pick<AppData, 'checkIns' | 'seizures'>) {
  const groups = [{ title: 'Bối cảnh ghi cùng cơn', unit: 'cơn', rows: tally(seizures.map(s => s.contexts)) }, { title: 'Khó chịu đã ghi', unit: 'ngày', rows: tally(checkIns.map(c => c.symptoms)) }].filter(g => g.rows.length);
  if (!groups.length) return null;
  return <section className="card care-report"><h2>Điều nên trao đổi với bác sĩ</h2><div className="content-grid">{groups.map(g => <div key={g.title}><h3>{g.title}</h3><ul>{g.rows.map(([label, count]) => <li key={label}><span>{label}</span><strong>{count} {g.unit}</strong></li>)}</ul></div>)}</div><p className="source">Chỉ đếm những gì bạn đã ghi trong kỳ này. Xuất hiện cùng lúc không có nghĩa là nguyên nhân.</p></section>;
}

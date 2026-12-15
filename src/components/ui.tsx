import { useEffect, useRef, type ReactNode } from 'react';
import { X, HeartPulse, type LucideIcon } from 'lucide-react';

export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand"><span className="brand-symbol"><HeartPulse size={25} strokeWidth={1.8} /></span>{!compact && <span>Sức Khỏe<span className="brand-sub">MỖI NGÀY</span></span>}</div>;
}
export function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }} aria-label={title}>
    <div className="modal-heading"><h2>{title}</h2><button className="icon-btn" onClick={close} aria-label="Đóng"><X size={21} /></button></div>
    <div className="modal-body">{children}</div>
  </dialog>;
}
export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon size={27} strokeWidth={1.5} /></span><h3>{title}</h3><p>{text}</p>{children}</div>;
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Metric({ label, value, suffix, detail, icon: Icon, tone = 'green' }: { label: string; value: ReactNode; suffix?: string; detail: string; icon: LucideIcon; tone?: string }) {
  return <article className="metric card"><div className="metric-top"><span>{label}</span><span className={`icon-tile ${tone}`}><Icon size={19} /></span></div><div className="metric-value">{value}<span>{suffix}</span></div><p>{detail}</p></article>;
}

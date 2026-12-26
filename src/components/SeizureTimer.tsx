import { useEffect, useState } from 'react';
import { Siren, Timer } from 'lucide-react';
import { elapsedLabel, EMERGENCY_SECONDS } from '../lib/care';

const KEY = 'suckhoe:seizure-timer';
export interface TimedSeizure { startedAt: Date; minutes: number; }
// The start time is stored so closing the dialog or reloading never loses a running timer.
function stored() {
  try { const value = Number(localStorage.getItem(KEY)); return value > 0 && value <= Date.now() && Date.now() - value < 6 * 3600000 ? value : null; } catch { return null; }
}
export default function SeizureTimer({ emergencyNumber, record }: { emergencyNumber: string; record: (timed: TimedSeizure) => void }) {
  const [start, setStart] = useState(stored), [now, setNow] = useState(Date.now), [end, setEnd] = useState<number | null>(null);
  const running = start !== null && end === null;
  const seconds = start === null ? 0 : Math.max(0, Math.floor(((end ?? now) - start) / 1000));
  const urgent = seconds >= EMERGENCY_SECONDS;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    let lock: WakeLockSentinel | undefined, stopped = false;
    // Keeps the screen on where supported; timing itself does not depend on it.
    navigator.wakeLock?.request('screen').then(l => { if (stopped) void l.release(); else lock = l; }).catch(() => {});
    return () => { stopped = true; clearInterval(timer); void lock?.release(); };
  }, [running]);
  useEffect(() => { if (running && urgent) navigator.vibrate?.([400, 200, 400, 200, 400]); }, [running, urgent]);
  function begin() { const time = Date.now(); try { localStorage.setItem(KEY, String(time)); } catch { /* Still runs while the dialog is open. */ } setNow(time); setEnd(null); setStart(time); }
  function clear() { try { localStorage.removeItem(KEY); } catch { /* Nothing stored. */ } }
  if (start === null) return <button className="btn outlined full-width" onClick={begin}><Timer size={18} />Bấm giờ cơn</button>;
  return <div className={`seizure-timer ${urgent ? 'urgent' : ''}`}>
    <p className="timer-value" role="timer" aria-label="Thời gian cơn">{elapsedLabel(seconds)}</p>
    {urgent ? <p role="alert"><strong>Đã 5 phút. Gọi cấp cứu ngay.</strong></p> : <p>Gọi cấp cứu nếu cơn kéo dài đến 5 phút.</p>}
    {urgent && running && emergencyNumber && <a className="btn timer-call" href={`tel:${emergencyNumber.replace(/[^+\d]/g, '')}`}><Siren size={18} />Gọi {emergencyNumber}</a>}
    {running ? <button className="btn primary full-width" onClick={() => { setEnd(Date.now()); clear(); }}>Cơn đã dừng</button>
      : <div className="button-row"><button className="btn primary" onClick={() => record({ startedAt: new Date(start), minutes: Math.max(0.1, Math.round(seconds / 6) / 10) })}>Ghi nhận cơn này</button><button className="btn outlined" onClick={() => { setStart(null); setEnd(null); }}>Bỏ kết quả</button></div>}
  </div>;
}

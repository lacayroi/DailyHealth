import { useEffect, useRef, useState } from 'react';
import { Headphones, Pause, Play } from 'lucide-react';

const tracks = [
  { file: 'loi-nang', title: 'Lối nắng', detail: 'Nhịp đều · 96 BPM' },
  { file: 'ven-ho', title: 'Ven hồ', detail: 'Thong thả · 78 BPM' },
  { file: 'gio-chieu', title: 'Gió chiều', detail: 'Êm dịu · 66 BPM' },
];
const key = 'suckhoe:walking-music';
function preferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    return { track: tracks.find(t => t.file === saved.track) ?? tracks[0], auto: saved.auto === true };
  } catch { return { track: tracks[0], auto: false }; }
}
const trackUrl = (file: string) => import.meta.env.BASE_URL + 'music/' + file + '.mp3';

export default function WalkingMusic({ home }: { home: boolean }) {
  const [initial] = useState(preferences);
  const [track, setTrack] = useState(initial.track);
  const [auto, setAuto] = useState(initial.auto);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  function play() {
    setMessage('');
    audio.current?.play().catch((error: DOMException) => {
      if (error.name === 'AbortError') return;
      setMessage(error.name === 'NotAllowedError' ? 'Chạm Phát nhạc để bắt đầu nghe.' : 'Chưa phát được bản nhạc. Hãy thử phát lại.');
    });
  }
  useEffect(() => {
    const player = audio.current!;
    if (initial.auto) play();
    return () => player.pause();
  }, [initial]);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify({ track: track.file, auto })); } catch { /* Playback still works for this session. */ }
  }, [track, auto]);
  return <>
    <audio ref={audio} src={trackUrl(initial.track.file)} preload="none" loop
      onPlaying={() => { setPlaying(true); setMessage(''); }} onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); setMessage('Chưa tải được bản nhạc. Hãy thử phát lại.'); }} />
    {(home || playing || message) && <section className="card walking-music" aria-label="Nhạc đi bộ">
      <div className="music-heading"><Headphones size={21} /><h2>Nhạc đi bộ</h2></div>
      <div className="music-controls">
        <select aria-label="Chọn bản nhạc" value={track.file} onChange={e => {
          const next = tracks.find(t => t.file === e.target.value)!;
          const player = audio.current!;
          const resume = !player.paused;
          player.src = trackUrl(next.file);
          setTrack(next);
          setMessage('');
          if (resume) play();
        }}>{tracks.map(t => <option key={t.file} value={t.file}>{t.title} · {t.detail}</option>)}</select>
        <button className="btn primary" onClick={() => { if (playing) audio.current?.pause(); else play(); }}>
          {playing ? <Pause size={17} /> : <Play size={17} />}{playing ? 'Tạm dừng' : 'Phát nhạc'}
        </button>
      </div>
      {home && <label className="checkbox-field music-auto"><input type="checkbox" checked={auto} onChange={e => {
        setAuto(e.target.checked);
        if (e.target.checked) play();
      }} />Phát nhạc khi mở app</label>}
      {message && <p className="source" role="status">{message}</p>}
    </section>}
  </>;
}

import { useEffect, useRef, useState } from 'react';
import { parseMusicLink, type MusicLink } from '../lib/musicLink';
import { songGroups, songLink } from '../lib/songs';
import { Headphones, Pause, Play } from 'lucide-react';

const tracks = [
  { file: 'loi-nang', title: 'Lối nắng', detail: 'Nhịp đều · 96 BPM' },
  { file: 'ven-ho', title: 'Ven hồ', detail: 'Thong thả · 78 BPM' },
  { file: 'gio-chieu', title: 'Gió chiều', detail: 'Êm dịu · 66 BPM' },
  { file: 'ban-mai', title: 'Ban mai', detail: 'Nhẹ nhàng · 88 BPM' },
  { file: 'qua-doi', title: 'Qua đồi', detail: 'Rộn ràng · 104 BPM' },
  { file: 'duoi-tan-la', title: 'Dưới tán lá', detail: 'Thong thả · 72 BPM' },
  { file: 'pho-som', title: 'Phố sớm', detail: 'Tươi vui · 110 BPM' },
  { file: 'song-em', title: 'Sóng êm', detail: 'Chậm rãi · 60 BPM' },
  { file: 'doc-bo-song', title: 'Dọc bờ sông', detail: 'Nhịp đều · 92 BPM' },
];
const key = 'suckhoe:walking-music';
function preferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    return { track: tracks.find(t => t.file === saved.track) ?? tracks[0], auto: saved.auto === true };
  } catch { return { track: tracks[0], auto: false }; }
}
const trackUrl = (file: string) => import.meta.env.BASE_URL + 'music/' + file + '.mp3';

export default function WalkingMusic({ home, online }: { home: boolean; online: boolean }) {
  const [initial] = useState(preferences);
  const [track, setTrack] = useState(initial.track);
  const [auto, setAuto] = useState(initial.auto);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const [external, setExternal] = useState(false);
  const [link, setLink] = useState<MusicLink | null>(null);
  const [input, setInput] = useState(() => {
    try { return localStorage.getItem(key + ':link') || ''; } catch { return ''; }
  });
  const [linkError, setLinkError] = useState('');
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
    {(home || playing || message || link) && <section className="card walking-music" aria-label="Nhạc đi bộ">
      <div className="music-heading"><Headphones size={21} /><h2>Nhạc đi bộ</h2></div>
      {home && <div className="music-source segmented" aria-label="Nguồn nhạc">
        <button aria-pressed={!external} className={!external ? 'selected' : ''} onClick={() => { setExternal(false); setLink(null); }}>Thư viện ({tracks.length})</button>
        <button aria-pressed={external} className={external ? 'selected' : ''} onClick={() => { audio.current?.pause(); setMessage(''); setExternal(true); }}>Nhạc trẻ · YouTube / Spotify</button>
      </div>}
      {external ? <>
        {link && <div className="stream-player">
          {online && <iframe key={link.embed} title={'Trình phát ' + link.platform} src={link.embed} height={link.platform === 'Spotify' ? 152 : 220} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />}
          <div className="button-row"><a className="text-btn" href={link.url} target="_blank" rel="noreferrer">Mở trên {link.platform}</a>
          <button className="text-btn" onClick={() => setLink(null)}>Đóng trình phát</button></div>
        </div>}
        {home && <div className="song-list">{songGroups.map(group => <details key={group.name} open={group === songGroups[0]}>
          <summary>{group.name}</summary>
          <div>{group.songs.map(song => {
            const next = songLink(group.songs, song.id);
            return <button key={song.id} className="song" disabled={!online} aria-pressed={link?.embed === next.embed} onClick={() => setLink(next)}><Play size={15} />{song.title}</button>;
          })}</div>
        </details>)}<p className="source">Phát từ YouTube, hết bài tự chuyển bài kế tiếp. Nhạc có thể dừng khi khóa màn hình.</p></div>}
        {home && <form className="stream-form" onSubmit={e => {
          e.preventDefault();
          const next = parseMusicLink(input);
          if (!next) { setLinkError('Hãy dùng liên kết chia sẻ từ YouTube hoặc open.spotify.com.'); return; }
          setLinkError(''); setLink(next); setInput(next.url);
          try { localStorage.setItem(key + ':link', next.url); } catch { /* Session only. */ }
        }}>
          <label className="field"><span>Liên kết bài hoặc danh sách phát</span><input type="url" required value={input} placeholder="Dán liên kết chia sẻ" onChange={e => { setInput(e.target.value); setLinkError(''); }} /></label>
          <button className="btn outlined" disabled={!online}>Mở trình phát</button>
        </form>}
        {linkError && <p role="alert" className="form-error">{linkError}</p>}
        {!online && <p className="muted">Cần có mạng để nghe trực tuyến. Bạn có thể nghe nhạc trong Thư viện.</p>}
      </> : <><div className="music-controls">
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
      </>}
      {message && <p className="source" role="status">{message}</p>}
    </section>}
  </>;
}

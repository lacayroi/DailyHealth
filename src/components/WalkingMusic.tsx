import { useEffect, useRef, useState, type RefObject } from 'react';
import { parseMusicLink, type MusicLink } from '../lib/musicLink';
import { songGroups, songLink, spotifySearch } from '../lib/songs';
import { addSong, loadSongs, removeSong, type MySong } from '../lib/myMusic';
import { Headphones, Pause, Play, SkipBack, SkipForward, Trash2, Upload } from 'lucide-react';

interface Track { file: string; title: string; detail?: string; blob?: Blob }
const tracks: Track[] = [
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
    return { track: tracks.find(t => t.file === saved.track) ?? tracks[0], own: String(saved.track ?? '').startsWith('my:') ? saved.track as string : '', repeatOne: saved.repeatOne === true, auto: saved.auto === true };
  } catch { return { track: tracks[0], own: '', repeatOne: false, auto: false }; }
}
const ownTrack = (song: MySong): Track => ({ file: 'my:' + song.id, title: song.title, blob: song.blob });
const trackUrl = (file: string) => import.meta.env.BASE_URL + 'music/' + file + '.mp3';

const byTitle = (a: Track, b: Track) => a.title.localeCompare(b.title, 'vi') || a.file.localeCompare(b.file);
const elapsed = (seconds: number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

function TrackProgress({ audio }: { audio: RefObject<HTMLAudioElement | null> }) {
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  useEffect(() => {
    const player = audio.current!;
    const update = () => {
      setPosition(Math.floor(player.currentTime));
      setDuration(Number.isFinite(player.duration) ? player.duration : 0);
    };
    update();
    const events = ['timeupdate', 'durationchange', 'emptied'];
    for (const event of events) player.addEventListener(event, update);
    return () => { for (const event of events) player.removeEventListener(event, update); };
  }, [audio]);
  return <div className="track-progress">
    <span>{elapsed(position)}</span>
    <input type="range" aria-label="Tua bản nhạc" min={0} max={duration} step="any" value={Math.min(position, duration)}
      disabled={!duration} aria-valuetext={elapsed(position) + ' / ' + elapsed(duration)}
      onChange={e => { const seconds = e.currentTarget.valueAsNumber; if (audio.current && duration) { audio.current.currentTime = seconds; setPosition(seconds); } }} />
    <span>{duration ? elapsed(duration) : '—'}</span>
  </div>;
}

export default function WalkingMusic({ home, online }: { home: boolean; online: boolean }) {
  const [initial] = useState(preferences);
  const [track, setTrack] = useState(initial.track);
  const [auto, setAuto] = useState(initial.auto);
  const [repeatOne, setRepeatOne] = useState(initial.repeatOne);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const [external, setExternal] = useState(false);
  const [link, setLink] = useState<MusicLink | null>(null);
  const [input, setInput] = useState(() => {
    try { return localStorage.getItem(key + ':link') || ''; } catch { return ''; }
  });
  const [linkError, setLinkError] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  const [own, setOwn] = useState<Track[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [adding, setAdding] = useState(false);
  const pendingOwn = useRef(initial.own), objectUrl = useRef('');
  function play() {
    setMessage('');
    audio.current?.play().catch((error: DOMException) => {
      if (error.name === 'AbortError') return;
      setMessage(error.name === 'NotAllowedError' ? 'Chạm Phát nhạc để bắt đầu nghe.' : 'Chưa phát được bản nhạc. Hãy thử phát lại.');
    });
  }
  function choose(next: Track, start: boolean) {
    const player = audio.current!;
    pendingOwn.current = '';
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = next.blob ? URL.createObjectURL(next.blob) : '';
    player.src = objectUrl.current || trackUrl(next.file);
    setTrack(next); setMessage('');
    if (start) play();
  }
  function skip(step: number) {
    const list = track.blob ? own : tracks;
    const at = list.findIndex(t => t.file === track.file);
    choose(list[(at + step + list.length) % list.length], true);
  }
  async function add(files: File[]) {
    setAdding(true); setMessage('');
    let failed = 0;
    // Ask the browser not to clear saved songs when storage runs low.
    await navigator.storage?.persist?.().catch(() => false);
    const added: Track[] = [];
    for (const file of files) {
      try { added.push(ownTrack(await addSong(file))); }
      catch { failed++; }
    }
    if (added.length) {
      added.sort(byTitle);
      setOwn(list => [...list, ...added].sort(byTitle));
      choose(added[0], !audio.current!.paused);
    }
    if (failed) setMessage(`Chưa lưu được ${failed} bài. Kiểm tra dung lượng trống rồi thử lại.`);
    setAdding(false);
  }
  async function removeCurrent() {
    if (!confirm(`Xóa “${track.title}” khỏi app? Tệp gốc trên máy vẫn còn.`)) return;
    try {
      await removeSong(track.file.slice(3));
      const list = own.filter(t => t.file !== track.file);
      setOwn(list); audio.current!.pause(); choose(list[0] ?? tracks[0], false);
    } catch { setMessage('Chưa xóa được bài này. Hãy thử lại.'); }
  }
  useEffect(() => {
    const player = audio.current!;
    let active = true;
    if (initial.auto && !initial.own) play();
    loadSongs().then(songs => {
      if (!active) return;
      const list = songs.map(ownTrack).sort(byTitle); setOwn(list);
      const saved = list.find(t => t.file === pendingOwn.current);
      if (saved) choose(saved, initial.auto);
      pendingOwn.current = '';
    }).catch(() => { if (active) pendingOwn.current = ''; }).finally(() => { if (active) setLibraryReady(true); });
    return () => { active = false; player.pause(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = ''; };
  }, [initial]);
  useEffect(() => {
    if (pendingOwn.current) return;
    try { localStorage.setItem(key, JSON.stringify({ track: track.file, auto, repeatOne })); } catch { /* Playback still works for this session. */ }
  }, [track, auto, repeatOne]);
  // Title and buttons on the phone's lock screen.
  useEffect(() => {
    if (!('mediaSession' in navigator) || external) return;
    const media = navigator.mediaSession;
    if (typeof MediaMetadata !== 'undefined') media.metadata = new MediaMetadata({ title: track.title, artist: track.blob ? 'Nhạc của tôi' : 'Nhạc đi bộ', album: 'Sức Khỏe Mỗi Ngày',
      artwork: [{ src: import.meta.env.BASE_URL + 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    const actions: [MediaSessionAction, () => void][] = [['play', play], ['pause', () => audio.current?.pause()], ['nexttrack', () => skip(1)], ['previoustrack', () => skip(-1)]];
    const supported: MediaSessionAction[] = [];
    for (const [name, run] of actions) {
      try { media.setActionHandler(name, run); supported.push(name); } catch { /* Some browsers support only play and pause. */ }
    }
    return () => { media.metadata = null; for (const name of supported) media.setActionHandler(name, null); };
  }, [track, own, external]);
  return <>
    <audio ref={audio} src={trackUrl(initial.track.file)} preload="none" loop={repeatOne || (!!track.blob && own.length === 1)} onEnded={() => skip(1)}
      onPlaying={() => { setPlaying(true); setMessage(''); }} onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); setMessage('Chưa tải được bản nhạc. Hãy thử phát lại.'); }} />
    {(home || playing || message || link) && <section className="card walking-music" aria-label="Nhạc đi bộ">
      <div className="music-heading"><Headphones size={21} /><h2>Nhạc đi bộ</h2></div>
      {home && <div className="music-source segmented" aria-label="Nguồn nhạc">
        <button aria-pressed={!external} className={!external ? 'selected' : ''} onClick={() => { setExternal(false); setLink(null); }}>Thư viện ({tracks.length})</button>
        <button aria-pressed={external} className={external ? 'selected' : ''} onClick={() => { audio.current?.pause(); setMessage(''); pendingOwn.current = ''; setExternal(true); }}>Nhạc trẻ · YouTube / Spotify</button>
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
            return <div key={song.id} className="song-row"><button className="song" disabled={!online} aria-pressed={link?.embed === next.embed} onClick={() => setLink(next)}><Play size={15} />{song.title}</button>
              {!/phút|giờ/.test(song.title) && <a className="text-btn" href={spotifySearch(group.name, song.title)} target="_blank" rel="noreferrer" aria-label={'Tìm ' + song.title + ' trên Spotify'}>Spotify</a>}</div>;
          })}</div>
        </details>)}<p className="source">Chạm tên bài để phát từ YouTube; YouTube dừng khi khóa màn hình. Để nghe tiếp khi khóa máy, chạm Spotify và phát trong app Spotify, hoặc thêm tệp nhạc vào Thư viện.</p></div>}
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
        <select aria-label="Chọn bản nhạc" value={track.file} onChange={e => choose([...own, ...tracks].find(t => t.file === e.target.value)!, !audio.current!.paused)}>
          {own.length > 0 && <optgroup label="Nhạc của tôi">{own.map(t => <option key={t.file} value={t.file}>{t.title}</option>)}</optgroup>}
          <optgroup label="Nhạc có sẵn">{tracks.map(t => <option key={t.file} value={t.file}>{t.title} · {t.detail}</option>)}</optgroup>
        </select>
        <button className="icon-btn" aria-label="Bài trước" onClick={() => skip(-1)}><SkipBack size={18} /></button>
        <button className="btn primary" onClick={() => { if (playing) audio.current?.pause(); else play(); }}>
          {playing ? <Pause size={17} /> : <Play size={17} />}{playing ? 'Tạm dừng' : 'Phát nhạc'}
        </button>
        <button className="icon-btn" aria-label="Bài kế tiếp" onClick={() => skip(1)}><SkipForward size={18} /></button>
      </div>
      <TrackProgress audio={audio} />
      {home && <label className="checkbox-field"><input type="checkbox" checked={repeatOne} onChange={e => setRepeatOne(e.target.checked)} />Lặp một bài</label>}
      {home && <div className="my-music">
        <label className="btn outlined import-label"><Upload size={16} />{adding ? 'Đang lưu…' : 'Thêm nhạc từ máy'}<input type="file" multiple disabled={!libraryReady || adding} accept="audio/*,.mp3,.m4a,.aac,.wav" onChange={e => {
          const files = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; if (files.length) void add(files);
        }} /></label>
        {track.blob && <button className="text-btn danger" disabled={adding} onClick={() => void removeCurrent()}><Trash2 size={15} />Xóa bài này</button>}
        <p className="source">Nhạc trong Thư viện phát tiếp khi khóa màn hình và nghe được khi không có mạng. Bài bạn thêm chỉ lưu trên máy này.</p>
      </div>}
      {home && <label className="checkbox-field music-auto"><input type="checkbox" checked={auto} onChange={e => {
        setAuto(e.target.checked);
        if (e.target.checked) play();
      }} />Phát nhạc khi mở app</label>}
      </>}
      {message && <p className="source" role="status">{message}</p>}
    </section>}
  </>;
}

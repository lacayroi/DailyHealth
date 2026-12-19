import { useEffect, useRef, useState } from 'react';
import { parseMusicLink, type MusicLink } from '../lib/musicLink';
import { songGroups, songLink, spotifySearch } from '../lib/songs';
import { addSong, loadSongs, removeSong, type MySong } from '../lib/myMusic';
import { Headphones, Pause, Play, SkipForward, Trash2, Upload } from 'lucide-react';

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
    return { track: tracks.find(t => t.file === saved.track) ?? tracks[0], own: String(saved.track ?? '').startsWith('my:') ? saved.track as string : '', auto: saved.auto === true };
  } catch { return { track: tracks[0], own: '', auto: false }; }
}
const ownTrack = (song: MySong): Track => ({ file: 'my:' + song.id, title: song.title, blob: song.blob });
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
  const [own, setOwn] = useState<Track[]>([]);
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
    for (const file of files) { try { await addSong(file); } catch { failed++; } }
    try {
      const list = (await loadSongs()).map(ownTrack), known = new Set(own.map(t => t.file));
      setOwn(list);
      const first = list.find(t => !known.has(t.file));
      if (first) choose(first, !audio.current!.paused);
    } catch { failed = files.length; }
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
      const list = songs.map(ownTrack); setOwn(list);
      const saved = list.find(t => t.file === pendingOwn.current);
      if (saved) choose(saved, initial.auto);
      pendingOwn.current = '';
    }).catch(() => { pendingOwn.current = ''; });
    return () => { active = false; player.pause(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = ''; };
  }, [initial]);
  useEffect(() => {
    if (pendingOwn.current) return;
    try { localStorage.setItem(key, JSON.stringify({ track: track.file, auto })); } catch { /* Playback still works for this session. */ }
  }, [track, auto]);
  // Title and buttons on the phone's lock screen.
  useEffect(() => {
    if (!('mediaSession' in navigator) || external) return;
    const media = navigator.mediaSession;
    if (typeof MediaMetadata !== 'undefined') media.metadata = new MediaMetadata({ title: track.title, artist: track.blob ? 'Nhạc của tôi' : 'Nhạc đi bộ', album: 'Sức Khỏe Mỗi Ngày',
      artwork: [{ src: import.meta.env.BASE_URL + 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    const actions: [MediaSessionAction, () => void][] = [['play', play], ['pause', () => audio.current?.pause()], ['nexttrack', () => skip(1)], ['previoustrack', () => skip(-1)]];
    for (const [name, run] of actions) media.setActionHandler(name, run);
    return () => { media.metadata = null; for (const [name] of actions) media.setActionHandler(name, null); };
  }, [track, own, external]);
  return <>
    <audio ref={audio} src={trackUrl(initial.track.file)} preload="none" loop={!track.blob || own.length < 2} onEnded={() => skip(1)}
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
        <button className="btn primary" onClick={() => { if (playing) audio.current?.pause(); else play(); }}>
          {playing ? <Pause size={17} /> : <Play size={17} />}{playing ? 'Tạm dừng' : 'Phát nhạc'}
        </button>
        <button className="icon-btn" aria-label="Bài kế tiếp" onClick={() => skip(1)}><SkipForward size={18} /></button>
      </div>
      {home && <div className="my-music">
        <label className="btn outlined import-label"><Upload size={16} />{adding ? 'Đang lưu…' : 'Thêm nhạc từ máy'}<input type="file" multiple disabled={adding} accept="audio/*,.mp3,.m4a,.aac,.wav" onChange={e => {
          const files = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; if (files.length) void add(files);
        }} /></label>
        {track.blob && <button className="text-btn danger" onClick={() => void removeCurrent()}><Trash2 size={15} />Xóa bài này</button>}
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

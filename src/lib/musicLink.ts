export interface MusicLink { platform: 'YouTube' | 'Spotify'; embed: string; url: string }

export function parseMusicLink(input: string): MusicLink | null {
  let url: URL;
  try { url = new URL(input.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const path = url.pathname.split('/').filter(Boolean);
  if (url.hostname === 'open.spotify.com') {
    if (path[0]?.startsWith('intl-')) path.shift();
    const [type, id] = path;
    if (path.length !== 2 || !['track', 'album', 'playlist', 'episode', 'show'].includes(type) || !/^[A-Za-z0-9]{21,22}$/.test(id)) return null;
    return { platform: 'Spotify', url: 'https://open.spotify.com/' + type + '/' + id, embed: 'https://open.spotify.com/embed/' + type + '/' + id };
  }
  const short = url.hostname === 'youtu.be';
  if (!short && !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(url.hostname)) return null;
  const id = short ? path[0] : url.pathname === '/watch' ? url.searchParams.get('v') : ['shorts','live','embed'].includes(path[0]) ? path[1] : null;
  const list = url.searchParams.get('list');
  const playlist = list && /^[A-Za-z0-9_-]{2,100}$/.test(list) ? list : null;
  if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
    const suffix = playlist ? '&list=' + playlist : '';
    return { platform: 'YouTube', url: 'https://www.youtube.com/watch?v=' + id + suffix, embed: 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1' + suffix };
  }
  if (!short && url.pathname === '/playlist' && playlist) return {
    platform: 'YouTube', url: 'https://www.youtube.com/playlist?list=' + playlist,
    embed: 'https://www.youtube-nocookie.com/embed/videoseries?playsinline=1&list=' + playlist,
  };
  return null;
}

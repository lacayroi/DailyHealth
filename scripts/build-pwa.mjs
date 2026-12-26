import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = process.env.VITE_BASE_PATH || '/';
if (!base.startsWith('/') || !base.endsWith('/')) throw new Error('VITE_BASE_PATH must start and end with /.');
const manifest = {
  id: base, name: 'Sức Khỏe Mỗi Ngày', short_name: 'Sức Khỏe', lang: 'vi',
  description: 'Lịch thuốc, nhật ký sức khỏe và thời tiết. Chăm sóc từ những điều nhỏ.',
  start_url: `${base}#today`, scope: base, display: 'standalone', orientation: 'any',
  theme_color: '#356c5d', background_color: '#f6f8f5',
  icons: [192, 512].map(size => ({ src: `icons/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
  shortcuts: [{ name: 'Ghi nhận sức khỏe', url: `${base}#journal`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }],
};
await writeFile('dist/manifest.webmanifest', JSON.stringify(manifest, null, 2));
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? files(`${dir}/${e.name}`) : `${dir}/${e.name}`))).flat();
}
const paths = (await files('dist')).filter(p => !p.endsWith('/sw.js'));
const hash = createHash('sha256');
for (const path of paths) hash.update(await readFile(path));
const cache = `suckhoe-${hash.digest('hex').slice(0, 12)}`;
const assets = [base, ...paths.map(p => `${base}${p.slice(5)}`)];
const tips = JSON.parse(await readFile('src/lib/pushTips.json', 'utf8'));
const worker = `
const CACHE = ${JSON.stringify(cache)}, BASE = ${JSON.stringify(base)}, ASSETS = ${JSON.stringify(assets)}, TIPS = ${JSON.stringify(tips)};
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('suckhoe-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => { if (response.ok && !response.redirected) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then(cache => cache.put(BASE + 'index.html', copy))); } return response; }).catch(() => caches.match(BASE + 'index.html')));
    return;
  }
  if (!ASSETS.includes(url.pathname)) return;
  // Safari probes audio files with byte ranges, including during offline playback.
  if (url.pathname.endsWith('.mp3') && request.headers.has('Range')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const track = await cache.match(url.pathname, { ignoreVary: true });
      if (!track) return fetch(request);
      const file = await track.blob();
      const range = /^bytes=(\\d*)-(\\d*)$/i.exec(request.headers.get('Range'));
      if (!range) return track;
      const start = range[1] ? Number(range[1]) : Math.max(0, file.size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1;
      if (start > end || start >= file.size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + file.size } });
      return new Response(file.slice(start, end + 1), { status: 206, headers: {
        'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1),
        'Content-Range': 'bytes ' + start + '-' + end + '/' + file.size
      } });
    })());
    return;
  }
  // Static assets are identical across Origin/encoding variants. Dev previews may
  // add Vary: Origin, so use the precached response for module requests as well.
  event.respondWith(caches.open(CACHE).then(cache => cache.match(url.pathname, { ignoreVary: true })).then(cached => cached || fetch(request)));
});
self.addEventListener('push', event => {
  let kind = 'daily', advice = '';
  try { const payload = event.data.json(), value = payload.kind; if (['medication','daily','weekly','monthly','yearly','environment','refill','appointment','test'].includes(value)) kind = value;
    if (kind === 'refill') advice = 'Có thuốc sắp hết theo lịch của bạn. Mở app để đếm lại và chuẩn bị sớm.';
    if (kind === 'appointment') advice = payload.day === 'today' ? 'Hôm nay bạn có lịch tái khám. Mở app để chuẩn bị.' : payload.day === 'tomorrow' ? 'Ngày mai bạn có lịch tái khám. Mở app để chuẩn bị.' : 'Bạn có lịch tái khám trong tuần tới. Mở app để chuẩn bị.';
    // Only fixed texts shipped with the app are shown, never text from the message.
    if (kind === 'environment' && Array.isArray(payload.tips)) {
      const lines = payload.tips.filter(id => typeof id === 'string' && Object.hasOwn(TIPS, id)).slice(0, 3).map(id => TIPS[id]);
      if (lines.length) advice = (payload.day === 'tomorrow' ? 'Ngày mai: ' : 'Hôm nay: ') + lines.join(' ');
    }
  } catch {}
  const report = ['weekly','monthly','yearly'].includes(kind);
  event.waitUntil(self.registration.showNotification('Sức Khỏe Mỗi Ngày', {
    body: advice ? advice : kind === 'test' ? 'Thông báo thử đã đến thiết bị của bạn.' : report ? 'Đến lúc nhìn lại những ghi nhận của bạn. Mở app để xem báo cáo.' : 'Bạn có lời nhắc sức khỏe. Mở app để xem thông tin.',
    icon: BASE + 'icons/icon-192.png', badge: BASE + 'icons/icon-192.png', tag: 'health-' + kind,
    data: { url: BASE + (report ? '#reports' : kind === 'medication' || kind === 'refill' ? '#medications' : '#today') }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const requested = event.notification.data?.url;
  const target = [BASE + '#today', BASE + '#reports', BASE + '#medications'].includes(requested) ? requested : BASE + '#today';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    const client = clients.find(c => new URL(c.url).origin === self.location.origin && new URL(c.url).pathname.startsWith(BASE));
    return client ? client.navigate(target).then(() => client.focus()) : self.clients.openWindow(target);
  }));
});
`;
await writeFile('dist/sw.js', worker);
console.log(`PWA: ${paths.length} assets, scope ${base}, cache ${cache}`);

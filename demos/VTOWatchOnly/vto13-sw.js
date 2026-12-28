/*
  study13 影片快取（Service Worker），只作用於 vto13.html（註冊時限定 scope），不影響其他 study。
  study13/preloader.js 會先把影片完整下載到 Cache Storage；播放器要影片時由這裡直接回應，不再重新下載。
  （主機的 CSP 不允許 blob: 影片網址，所以不能用 URL.createObjectURL 的做法。）
*/
const VIDEO_CACHE = 'study13-video'; // 需與 study13/preloader.js 相同

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  // 只處理播放器發出的影片請求；preloader 的 fetch() 仍走網路，確保取得最新版影片
  if (event.request.destination === 'video') {
    event.respondWith(respondVideo(event.request));
  }
});

async function respondVideo(request) {
  let cached;
  try {
    const cache = await caches.open(VIDEO_CACHE);
    cached = await cache.match(request.url, { ignoreVary: true });
  } catch (err) {
    console.warn('Video cache unavailable:', err);
  }
  if (!cached) {
    return fetch(request);
  }

  const blob = await cached.blob();
  const size = blob.size;
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' };

  // 播放器（尤其 Safari）以 Range 分段讀取，必須回應 206
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) {
    headers['Content-Length'] = String(size);
    return new Response(blob, { status: 200, headers });
  }
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  headers['Content-Length'] = String(end - start + 1);
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}

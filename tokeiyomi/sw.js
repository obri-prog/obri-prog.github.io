// とけいよみ Service Worker: アプリ本体を先に保存して、オフラインでも開けるようにする。
// ファイルを変えたら CACHE_VERSION を 1 つ上げる（古い保存は activate で消える）。

const CACHE_VERSION = 20;
const CACHE_NAME = `tokeiyomi-v${CACHE_VERSION}`;

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/calc.js',
  './js/clock.js',
  './js/game.js',
  './js/icons.js',
  './js/sound.js',
  './js/speech.js',
  './js/store.js',
  './js/digitalquiz.js',
  './js/i18n.js',
  './js/timefmt.js',
  './js/lang/ja.js',
  './js/lang/en.js',
  './js/lang/zh.js',
  './js/lang/ko.js',
  './js/lang/es.js',
  './js/lang/fr.js',
  './js/readquiz.js',
  './js/timer.js',
  './js/progress.js',
  './js/until.js',
  './js/update.js',
  './js/stickerbook.js',
  './icons/icon.svg',
  './icons/icon-maskable.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // ブラウザの HTTP キャッシュの古いファイルを拾わないよう、取りなおす
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
  );
  // すぐには入れかえない。画面で「いれかえる」を押すと SKIP_WAITING が来る（js/update.js）。
  // はじめて入れたとき（前の版が無いとき）は、待たずにそのまま動く。
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('tokeiyomi-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// 同じ場所のファイルは「保存したものを先に」。無ければ取りに行き、取れたものを保存する。
// ページを開くとき（navigate）にオフラインなら index.html を返す。
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        });
    })
  );
});

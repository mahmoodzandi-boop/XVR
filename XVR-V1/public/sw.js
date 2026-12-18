
const VERSION = 'v4';
const CACHE_PREFIX = 'xvr-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${VERSION}`;
const ASSET_CACHE = `${CACHE_PREFIX}assets-${VERSION}`;

const SHELL_FILES = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg'
];

const API_PREFIX = '/api/';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);

    // فایل‌های ضروری را جداگانه ذخیره می‌کنیم تا خرابی یک فایل
    // مانع نصب کامل Service Worker نشود.
    await Promise.all(
      SHELL_FILES.map(async path => {
        try {
          const response = await fetch(path, { cache: 'no-store' });
          if (response.ok) {
            await cache.put(path, response);
          }
        } catch (error) {
          console.warn('XVR: Shell file could not be cached:', path);
        }
      })
    );

    // به‌جای فعال‌سازی اجباری، منتظر تأیید برنامه می‌مانیم.
    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of clients) {
      client.postMessage({
        type: 'XVR_UPDATE_READY',
        version: VERSION
      });
    }
  })());
});

self.addEventListener('message', event => {
  const message = event.data;

  if (message?.type === 'XVR_SKIP_WAITING') {
    self.skipWaiting();
  }

  if (message?.type === 'XVR_GET_VERSION') {
    event.source?.postMessage({
      type: 'XVR_VERSION',
      version: VERSION
    });
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith(CACHE_PREFIX) &&
          key !== SHELL_CACHE &&
          key !== ASSET_CACHE
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();

    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of clients) {
      client.postMessage({
        type: 'XVR_UPDATE_ACTIVATED',
        version: VERSION
      });
    }
  })());
});

async function networkFirst(request) {
  try {
    const response = await fetch(new Request(request, { cache: 'no-store' }));

    if (response.ok) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.put(request, response.clone());
    }

    return response;
  } catch {
    const cached = await caches.match(request);

    if (cached) return cached;

    const fallback = await caches.match('/index.html');

    if (fallback) return fallback;

    return new Response('اتصال برقرار نیست. لطفاً دوباره تلاش کنید.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);

  if (cached) return cached;

  try {
    const response = await fetch(request);

    if (response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }

    return response;
  } catch {
    return new Response('فایل موردنظر در دسترس نیست.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // فقط درخواست‌های مربوط به دامنه خود برنامه
  if (url.origin !== self.location.origin) return;

  // API و WebSocket نباید وارد کش شوند.
  if (
    url.pathname.startsWith(API_PREFIX) ||
    url.pathname === '/ws'
  ) {
    return;
  }

  // صفحات HTML همیشه اول از شبکه دریافت می‌شوند
  // تا نسخه جدید برنامه سریع‌تر در دسترس قرار بگیرد.
  if (
    request.mode === 'navigate' ||
    request.destination === 'document'
  ) {
    event.respondWith(networkFirst(request));
    return;
  }

  // فایل‌های استاتیک و منابع برنامه
  if (
    ['script', 'style', 'image', 'font', 'worker'].includes(
      request.destination
    )
  ) {
    event.respondWith(cacheFirst(request));
  }
});

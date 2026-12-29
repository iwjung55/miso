/*
 * Daymark offline shell. Vite supplies a manifest of static files and
 * their integrity metadata. Personal records stay in IndexedDB.
 */
const VERSION = '__VERSION__';
const PREFIX = `caffeine-tracker-${self.registration.scope}:`;
const CACHE = PREFIX + VERSION;
const PRECACHE = __PRECACHE__;
const scoped = (path) => new URL(path, self.registration.scope).href;
const shell = scoped('./');
const files = new Map(Object.entries(PRECACHE).map(([path, integrity]) => [scoped(path), integrity]));
const versions = async () => (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);

async function installShell() {
  const cache = await caches.open(CACHE);
  // One atomic batch. Never let a partial rollout, cached old index or
  // HTML fallback for a missing module replace the working copy.
  await cache.addAll([...files].map(([url, integrity]) => new Request(url, { cache: 'reload', integrity })));
}

async function prepare() {
  try {
    await installShell();
  } catch (error) {
    // Failed installations must not accumulate empty caches. A rollback
    // can reuse a complete prior release, so never delete a populated one.
    if (!(await (await caches.open(CACHE)).keys()).length) await caches.delete(CACHE);
    throw error;
  }
  await self.skipWaiting();
}

self.addEventListener('install', (event) => {
  event.waitUntil(prepare());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Keep one previous release for a page that already received its
      // HTML but has not requested its hashed modules or fonts yet.
      let kept = false;
      for (const key of (await versions()).reverse()) {
        if (!kept && (await caches.match(shell, { cacheName: key, ignoreVary: true }))) kept = true;
        else await caches.delete(key);
      }
      // No forced reload. An open goal or drink draft stays in its window.
      await self.clients.claim();
    })(),
  );
});

// Registration alone doesn't prove that the browser kept the files.
// Report only the state of this worker’s static assets, never log data.
async function offlineStatus(repair, entry) {
  const cache = await caches.open(CACHE);
  const available = new Set((await cache.keys()).map((request) => request.url));
  if ([...files.keys()].some((url) => !available.has(url))) {
    if (!repair) return 'missing';
    await installShell();
  }
  return files.has(entry) ? 'ready' : 'updated';
}

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (event.data?.type !== 'daymark:offline' || !port) return;
  event.waitUntil(
    offlineStatus(event.data.repair === true, event.data.entry)
      .then((state) => port.postMessage(state))
      .catch(() => port.postMessage('missing')),
  );
});

// If the browser stops permitting cache reads, keep online launches working.
const match = (url, cacheName = CACHE) => caches.match(url, { cacheName, ignoreVary: true }).catch(() => undefined);

async function previousAsset(request) {
  for (const key of (await versions().catch(() => [])).reverse()) {
    const hit = await match(request, key);
    if (hit) return hit;
  }
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    // Daymark routes via hashes. Ignore launch parameters without storing
    // them and leave unrelated documents on this origin to the network.
    const { pathname } = new URL(request.url);
    if (pathname !== new URL(shell).pathname && pathname !== new URL(scoped('index.html')).pathname) return;
    event.respondWith(match(shell).then((hit) => hit || fetch(request)));
    return;
  }
  if (files.has(request.url)) {
    event.respondWith(match(request).then((hit) => hit || fetch(request)));
  } else if (request.url.startsWith(scoped('assets/'))) {
    event.respondWith(previousAsset(request));
  }
});

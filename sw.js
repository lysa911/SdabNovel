/* SdabNovel offline shell.
   Network-first for the app shell so a new deploy is never trapped behind a stale
   cache; stale-while-revalidate for covers, icons and web fonts. */
const CACHE = "sdabnovel-v5";
const SHELL = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest"];
const SHELL_PATHS = new Set(SHELL.map(entry => new URL(entry, self.location.href).pathname));

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request){
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (error) {
    const cached = await cache.match(request)
      || await cache.match(new URL("index.html", self.location.href).pathname);
    if (cached) return cached;
    throw error;
  }
}

async function staleWhileRevalidate(request){
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(response => {
      if (response.ok || response.type === "opaque") cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) return cached;
  const fresh = await network;
  return fresh || Response.error();
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const font = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!sameOrigin && !font) return;

  const shell = sameOrigin && (request.mode === "navigate" || SHELL_PATHS.has(url.pathname));
  event.respondWith(shell ? networkFirst(request) : staleWhileRevalidate(request));
});

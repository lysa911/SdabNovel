/* SdabNovel offline shell.
   The shell (page, styles, script, manifest, legal pages, i18n dictionaries)
   is network-first with a short deadline — a launch runs the build that is
   live now — and falls back to the precached copy when the network is slow or
   gone. Covers, icons and the self-hosted Khmer webfont are
   stale-while-revalidate: they never change under a fixed catalogue. */
const CACHE = "sdabnovel-v317";
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "api-client.mjs",
  "manifest.webmanifest",
  "success.html",
  "success.js",
  "success.css",
  "terms.html",
  "privacy.html",
  "refund.html",
  "support.html",
  "i18n/index.mjs",
  "i18n/page.mjs",
  "i18n/boot.mjs",
  "i18n/prepaint.js",
  "i18n/locales/en.json",
  "i18n/locales/km.json"
];
const SHELL_PATHS = new Set(SHELL.map(entry => new URL(entry, self.location.href).pathname));
/* the catalogue is fixed, so the covers and icons are precached whole:
   a cold offline boot renders with real art. The Khmer webfont and its
   license are precached too so Khmer text renders offline. */
const EXTRA = [
  "assets/covers/lantern-at-dawn.webp",
  "assets/covers/renegade-immortal.webp",
  "assets/covers/remarried-empress.webp",
  "assets/covers/my-vampire-system.webp",
  "assets/covers/hidden-marriage.webp",
  "assets/covers/damn-reincarnation.webp",
  "assets/covers/the-martial-unity.webp",
  "assets/covers/armipotent.webp",
  "assets/covers/master-of-none.webp",
  "assets/covers/the-god-eater.webp",
  "assets/covers/reborn-as-an-extra.webp",
  "assets/covers/death-and-me.webp",
  "assets/covers/the-first-legendary-beast-master.webp",
  "assets/covers/reincarnated-as-a-fox-with-system.webp",
  "assets/covers/warlock-of-the-magus-world.webp",
  "assets/covers/the-knights-mysterious-maid.webp",
  "assets/covers/sleeping-with-the-ceo.webp",
  "assets/covers/alchemy-emperor-of-the-divine-dao.webp",
  "assets/covers/path-to-immortality-begins-with-marriage.webp",
  "assets/covers/reincarnation-of-the-strongest-sword-god.webp",
  "assets/covers/pride-and-prejudice.webp",
  "assets/covers/the-great-gatsby.webp",
  "assets/covers/frankenstein.webp",
  "assets/covers/the-picture-of-dorian-gray.webp",
  "assets/covers/jane-eyre.webp",
  "assets/covers/moby-dick.webp",
  "assets/covers/the-adventures-of-sherlock-holmes.webp",
  "assets/covers/little-women.webp",
  "assets/covers/meditations.webp",
  "assets/covers/the-art-of-money-getting.webp",
  "assets/covers/the-art-of-war.webp",
  "assets/covers/the-richest-man-in-babylon.webp",
  "assets/covers/the-science-of-getting-rich.webp",
  "assets/covers/the-way-to-wealth.webp",
  "assets/covers/acres-of-diamonds.webp",
  "assets/covers/as-a-man-thinketh.webp",
  "assets/covers/the-game-of-life-and-how-to-play-it.webp",
  "assets/covers/essays.webp",
  "assets/covers/short-works.webp",
  "assets/covers/the-prophet.webp",
  "assets/icons/icon-192-v3.png",
  "assets/icons/icon-512-v3.png",
  "assets/icons/maskable-512-v3.png",
  "assets/icons/apple-touch-icon-v3.png",
  "assets/icons/favicon-v3.svg",
  "assets/icons/favicon-32x32.png",
  "assets/icons/favicon-16x16.png",
  "assets/icons/favicon-48x48.png",
  "favicon.ico",
  "assets/icons/sdab-mark.svg",
  "assets/fonts/noto-sans-khmer-khmer-variable.woff2",
  "assets/fonts/OFL.txt"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache =>
        cache.addAll(SHELL)
          .then(() => Promise.allSettled(EXTRA.map(entry => cache.add(entry))))
      )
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

function revalidate(request, cache){
  return fetch(request)
    .then(response => {
      if (response.ok || response.type === "opaque") cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
}

/* The shell is network-first with a short deadline: a launch after a deploy runs
   the build that is live right now, so a fix never hides behind a cache, and a
   launch with no network still paints the precached copy. Only a request the
   network did not answer inside the deadline is served from cache. */
const SHELL_DEADLINE = 1200;
async function shellResponse(request){
  const cache = await caches.open(CACHE);
  const cachedPage = name => new URL(name, self.location.href).pathname;
  const fallbackPages = {
    "/": cachedPage("index.html"),
    "/index.html": cachedPage("index.html"),
    "/payment/success": cachedPage("success.html"),
    "/success": cachedPage("success.html"),
    "/success.html": cachedPage("success.html"),
    "/terms": cachedPage("terms.html"),
    "/terms.html": cachedPage("terms.html"),
    "/privacy": cachedPage("privacy.html"),
    "/privacy.html": cachedPage("privacy.html"),
    "/refund": cachedPage("refund.html"),
    "/refund.html": cachedPage("refund.html"),
    "/support": cachedPage("support.html"),
    "/support.html": cachedPage("support.html")
  };
  const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  const fallback = fallbackPages[path] || cachedPage("index.html");
  // deep links (?book=…), /payment/success?order=…, /terms?lang=km and a bare "/"
  // resolve to the matching cached shell page
  const cached = await cache.match(request)
    || (request.mode === "navigate" ? await cache.match(fallback) : null);
  const network = revalidate(request, cache);
  if (!cached) return (await network) || Response.error();
  const winner = await Promise.race([
    network,
    new Promise(resolve => setTimeout(() => resolve(null), SHELL_DEADLINE))
  ]);
  return (winner && winner.ok) ? winner : cached;
}

async function staleWhileRevalidate(request){
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = revalidate(request, cache);
  if (cached) return cached;
  const fresh = await network;
  return fresh || Response.error();
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin || url.pathname.startsWith("/api/")) return;

  const shell = request.mode === "navigate" || SHELL_PATHS.has(url.pathname);
  event.respondWith(shell ? shellResponse(request) : staleWhileRevalidate(request));
});

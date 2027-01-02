// Branding, metadata, PWA icon, robots/sitemap and indexation contract tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../index.mjs';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readText = rel => readFileSync(resolve(ROOT, rel), 'utf8');
const readJson = rel => JSON.parse(readText(rel));
const KHMER_RE = /[\u1780-\u17FF]/;

const EN = readJson('i18n/locales/en.json');
const KM = readJson('i18n/locales/km.json');

const ICON_FILES = {
  'assets/icons/favicon-v3.svg': { mime: 'image/svg+xml' },
  'assets/icons/favicon-16x16.png': { mime: 'image/png', size: [16, 16] },
  'assets/icons/favicon-32x32.png': { mime: 'image/png', size: [32, 32] },
  'assets/icons/favicon-48x48.png': { mime: 'image/png', size: [48, 48] },
  'assets/icons/apple-touch-icon-v3.png': { mime: 'image/png', size: [180, 180] },
  'assets/icons/icon-192-v3.png': { mime: 'image/png', size: [192, 192] },
  'assets/icons/icon-512-v3.png': { mime: 'image/png', size: [512, 512] },
  'assets/icons/maskable-512-v3.png': { mime: 'image/png', size: [512, 512] },
  'assets/social/og-image.png': { mime: 'image/png', size: [1200, 630] }
};
const LEGACY_ICON_FILES = [
  'assets/icons/favicon.svg',
  'assets/icons/brand.svg',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/apple-touch-icon-v2.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-192-v2.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-512-v2.png',
  'assets/icons/maskable-512.png',
  'assets/icons/maskable-512-v2.png'
];

function pngInfo(buf) {
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'valid PNG signature');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25]
  };
}

function parseIco(buf) {
  assert.equal(buf.readUInt16LE(0), 0, 'ICO reserved field');
  assert.equal(buf.readUInt16LE(2), 1, 'ICO type 1');
  const count = buf.readUInt16LE(4);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    const off = 6 + i * 16;
    const width = buf[off] === 0 ? 256 : buf[off];
    const height = buf[off + 1] === 0 ? 256 : buf[off + 1];
    const bytes = buf.readUInt32LE(off + 8);
    const imageOffset = buf.readUInt32LE(off + 12);
    const image = buf.subarray(imageOffset, imageOffset + bytes);
    entries.push({ width, height, bytes, image });
  }
  return entries;
}

function parseAttrs(raw) {
  const attrs = {};
  for (const m of raw.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g)) attrs[m[1]] = m[2];
  return attrs;
}
function metas(html) {
  return [...html.matchAll(/<meta\b([^>]*?)\/?>/gi)].map(m => parseAttrs(m[1]));
}
function links(html) {
  return [...html.matchAll(/<link\b([^>]*?)\/?>/gi)].map(m => parseAttrs(m[1]));
}
function metaAll(html, attr, value) {
  return metas(html).filter(m => m[attr] === value);
}
function oneMeta(html, attr, value, label = value) {
  const found = metaAll(html, attr, value);
  assert.equal(found.length, 1, `exactly one <meta ${attr}="${label}">`);
  return found[0].content;
}
function oneLink(html, rel, extra = () => true) {
  const found = links(html).filter(l => (l.rel || '').split(/\s+/).includes(rel) && extra(l));
  assert.equal(found.length, 1, `exactly one <link rel="${rel}"> match`);
  return found[0];
}
function titleOf(html) {
  const found = [...html.matchAll(/<title\b([^>]*)>([\s\S]*?)<\/title>/gi)];
  assert.equal(found.length, 1, 'exactly one <title>');
  return { attrs: parseAttrs(found[0][1]), text: found[0][2] };
}
function jsonLdBlocks(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(m => /type\s*=\s*"application\/ld\+json"/i.test(m[1]))
    .map(m => ({ attrs: parseAttrs(m[1]), body: m[2] }));
}
function assertSharedHead(html, { pageUrl, ogType = 'website' }) {
  assert.equal(oneMeta(html, 'property', 'og:site_name'), 'SdabNovel');
  assert.equal(oneMeta(html, 'property', 'og:type'), ogType);
  assert.equal(oneMeta(html, 'property', 'og:url'), pageUrl);
  assert.equal(oneMeta(html, 'property', 'og:image'), 'https://sdabnovel.com/assets/social/og-image.png');
  assert.equal(oneMeta(html, 'property', 'og:image:type'), 'image/png');
  assert.equal(oneMeta(html, 'property', 'og:image:width'), '1200');
  assert.equal(oneMeta(html, 'property', 'og:image:height'), '630');
  assert.ok(oneMeta(html, 'property', 'og:image:alt').trim().length > 0);
  assert.equal(oneMeta(html, 'name', 'twitter:card'), 'summary_large_image');
  assert.equal(oneMeta(html, 'name', 'twitter:image'), 'https://sdabnovel.com/assets/social/og-image.png');
  assert.ok(oneMeta(html, 'name', 'twitter:image:alt').trim().length > 0);
  assert.ok(oneMeta(html, 'property', 'og:title').trim().length > 0);
  assert.ok(oneMeta(html, 'property', 'og:description').trim().length > 0);
  assert.ok(oneMeta(html, 'name', 'twitter:title').trim().length > 0);
  assert.ok(oneMeta(html, 'name', 'twitter:description').trim().length > 0);
  assert.equal(oneLink(html, 'canonical').href, pageUrl);
  assert.equal(oneMeta(html, 'name', 'robots'), 'index, follow');
  const iconHrefs = links(html).filter(l => l.rel === 'icon' || l.rel === 'apple-touch-icon').map(l => l.href);
  for (const expected of ['/favicon.ico', '/assets/icons/favicon-v3.svg', '/assets/icons/favicon-32x32.png', '/assets/icons/favicon-16x16.png', '/assets/icons/favicon-48x48.png', '/assets/icons/apple-touch-icon-v3.png']) {
    assert.ok(iconHrefs.includes(expected), `icon link ${expected} present`);
  }
}

async function listen(options = { dbPath: ':memory:' }) {
  const server = createApp(options);
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const origin = 'http://127.0.0.1:' + server.address().port;
  return { server, origin, close: () => new Promise((res, rej) => server.close(e => (e ? rej(e) : res()))) };
}
async function get(origin, path, init) {
  const res = await fetch(origin + (path.startsWith('/') ? path : '/' + path), init);
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buf, text: buf.toString('utf8') };
}

test('brand icon assets reuse the exact master mark and meet every declared size', () => {
  const masterSvg = readText('assets/icons/sdab-mark.svg');
  const masterPath = /<path[^>]*\sd="([^"]+)"/.exec(masterSvg) || null;
  assert.ok(masterPath && masterPath[1].length > 1000, 'master Khmer mark path exists');
  const faviconSvg = readText('assets/icons/favicon-v3.svg');
  assert.equal(faviconSvg.includes(`d="${masterPath[1]}"`), true, 'favicon SVG reuses the exact master mark path');
  assert.match(faviconSvg, /viewBox="0 0 64 64"/);
  assert.match(faviconSvg, /fill="#E0AA26"/, 'muted gold mark');
  assert.match(faviconSvg, /fill="#15130F"/, 'near-black tile');
  assert.match(faviconSvg, /stroke="#F6F1E7"/, 'ivory hairline ring');
  // The header still uses the same master path.
  const indexHtml = readText('index.html');
  assert.equal(indexHtml.includes(`d="${masterPath[1]}"`), true, 'header mark matches master path');

  for (const [rel, spec] of Object.entries(ICON_FILES)) {
    const path = resolve(ROOT, rel);
    assert.equal(existsSync(path), true, `${rel} exists`);
    const buf = readFileSync(path);
    if (rel.endsWith('.png')) {
      const info = pngInfo(buf);
      assert.deepEqual([info.width, info.height], spec.size, `${rel} dimensions`);
      if (rel === 'assets/social/og-image.png') {
        assert.equal(info.colorType, 2, 'social image is opaque RGB PNG');
      } else if (rel.includes('apple-touch-icon') || rel.includes('maskable')) {
        // Opaque install icons: Pillow-verified alpha min 255; RGBA PNG or opaque encoding accepted.
        assert.ok(info.bitDepth === 8);
      }
    }
  }
  // Multi-resolution favicon.ico contains 16/32/48 PNG frames matching the PNG assets.
  const ico = readFileSync(resolve(ROOT, 'assets/icons/favicon.ico'));
  const frames = parseIco(ico);
  assert.deepEqual(frames.map(f => [f.width, f.height]).sort((a, b) => a[0] - b[0]), [[16, 16], [32, 32], [48, 48]]);
  for (const frame of frames) {
    const info = pngInfo(frame.image);
    assert.deepEqual([info.width, info.height], [frame.width, frame.height], 'ICO frame is a real PNG with matching dimensions');
    const pngFile = readFileSync(resolve(ROOT, `assets/icons/favicon-${frame.width}x${frame.height}.png`));
    assert.equal(Buffer.compare(frame.image, pngFile), 0, `ICO ${frame.width}px frame matches PNG asset`);
  }
  // Legacy orange-book icon files are gone.
  for (const rel of LEGACY_ICON_FILES) {
    assert.equal(existsSync(resolve(ROOT, rel)), false, `${rel} removed`);
  }
  const assetNames = readdirSync(resolve(ROOT, 'assets/icons'));
  assert.ok(assetNames.includes('sdab-mark.svg') && assetNames.includes('favicon.ico') && assetNames.includes('favicon-v3.svg'));
});

test('raw index.html serves complete Khmer-default metadata, icons and WebSite JSON-LD without JavaScript', async t => {
  const app = await listen();
  t.after(() => app.close());
  const page = await get(app.origin, '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const html = page.text;

  assert.match(html, /<html[^>]*\blang="km"/i, 'default raw HTML language is Khmer');
  const title = titleOf(html);
  assert.equal(title.attrs['data-i18n'], 'meta.title');
  assert.equal(title.text, KM['meta.title']);
  assert.equal(title.text, 'SdabNovel | ស្តាប់ និងអានប្រលោមលោក');
  assert.equal(oneMeta(html, 'name', 'description'), KM['meta.description']);
  assert.equal(oneMeta(html, 'name', 'description'), 'ស្វែងរកប្រលោមលោក និងសៀវភៅជាភាសាខ្មែរ ស្តាប់ជំពូកដែលមាន និងរក្សាទុករឿងដែលអ្នកចូលចិត្ត។');
  assertSharedHead(html, { pageUrl: 'https://sdabnovel.com/' });
  assert.equal(oneMeta(html, 'property', 'og:locale'), 'km_KH');
  assert.equal(oneMeta(html, 'property', 'og:locale:alternate'), 'en_US');
  assert.equal(oneMeta(html, 'property', 'og:title'), KM['meta.title']);
  assert.equal(oneMeta(html, 'property', 'og:description'), KM['meta.description']);
  assert.equal(oneMeta(html, 'property', 'og:image:alt'), KM['meta.ogAlt']);
  assert.equal(oneMeta(html, 'name', 'twitter:title'), KM['meta.title']);
  assert.equal(oneMeta(html, 'name', 'twitter:description'), KM['meta.description']);
  assert.equal(oneMeta(html, 'name', 'twitter:image:alt'), KM['meta.ogAlt']);
  assert.ok(html.includes('rel="manifest" href="manifest.webmanifest"'));

  const blocks = jsonLdBlocks(html);
  assert.equal(blocks.length, 1, 'exactly one JSON-LD block');
  const ld = JSON.parse(blocks[0].body);
  assert.equal(ld['@context'], 'https://schema.org');
  assert.equal(ld['@type'], 'WebSite');
  assert.equal(ld.name, 'SdabNovel');
  assert.equal(ld.url, 'https://sdabnovel.com/');
  assert.equal(ld.aggregateRating, undefined);
  assert.equal(ld.author, undefined);
  assert.equal(ld.review, undefined);
  // The JSON-LD data block is hash-listed so the strict CSP test stays satisfied.
  const hash = 'sha256-' + createHash('sha256').update(blocks[0].body).digest('base64');
  assert.ok((page.headers.get('content-security-policy') || '').includes(`'${hash}'`), 'CSP covers JSON-LD block hash');

  // No stale icon references in any active public file.
  const activeFiles = ['index.html', 'manifest.webmanifest', 'sw.js', 'success.html', 'privacy.html', 'terms.html', 'support.html', 'refund.html', 'server/index.mjs', 'app.js', 'success.js', 'success.css', 'styles.css'];
  const stalePattern = /favicon\.svg|icon-192-v2|icon-512-v2|maskable-512-v2|apple-touch-icon-v2|brand\.svg|icon-192\.png|icon-512\.png|maskable-512\.png|apple-touch-icon\.png/;
  for (const rel of activeFiles) {
    assert.equal(stalePattern.test(readText(rel)), false, `${rel} has no legacy brand asset references`);
  }
  assert.equal(/sdabnovel-v316/.test(readText('sw.js')), false, 'service worker version bumped past v316');
});

test('all brand assets and manifest.png icons are served with HTTP 200 and correct MIME types', async t => {
  const app = await listen();
  t.after(() => app.close());
  for (const [rel, spec] of Object.entries(ICON_FILES)) {
    const res = await get(app.origin, '/' + rel);
    assert.equal(res.status, 200, rel);
    assert.match(res.headers.get('content-type') || '', new RegExp('^' + spec.mime.replace('+', '\\+')), `${rel} content type`);
    assert.equal(Buffer.compare(res.buf, readFileSync(resolve(ROOT, rel))), 0, `${rel} bytes match`);
    assert.match(res.headers.get('cache-control') || '', /public, max-age=604800/, `${rel} long-lived cache policy`);
  }
  const ico = await get(app.origin, '/favicon.ico');
  assert.equal(ico.status, 200);
  assert.equal(ico.headers.get('content-type'), 'image/x-icon');
  assert.equal(Buffer.compare(ico.buf, readFileSync(resolve(ROOT, 'assets/icons/favicon.ico'))), 0);
  assert.match(ico.headers.get('cache-control') || '', /public, max-age=/);
  const icoHead = await get(app.origin, '/favicon.ico', { method: 'HEAD' });
  assert.equal(icoHead.status, 200);
  assert.equal(icoHead.buf.length, 0);
  assert.equal(icoHead.headers.get('content-type'), 'image/x-icon');
  // Old orange-book URLs are no longer served.
  for (const rel of ['/assets/icons/favicon.svg', '/assets/icons/icon-192-v2.png', '/assets/icons/icon-512-v2.png', '/assets/icons/maskable-512-v2.png', '/assets/icons/apple-touch-icon-v2.png', '/assets/icons/brand.svg']) {
    assert.equal((await get(app.origin, rel)).status, 404, `${rel} returns 404`);
  }
  // Every icon link in index.html resolves to a 200 asset.
  const html = (await get(app.origin, '/')).text;
  for (const l of links(html).filter(x => x.rel === 'icon' || x.rel === 'apple-touch-icon')) {
    const res = await get(app.origin, l.href);
    assert.equal(res.status, 200, `icon ${l.href}`);
    assert.match(res.headers.get('content-type') || '', /^(image\/png|image\/svg\+xml|image\/x-icon)/);
  }
  // Manifest icons all exist and are served.
  const manifest = readJson('manifest.webmanifest');
  for (const icon of manifest.icons) {
    const res = await get(app.origin, '/' + icon.src);
    assert.equal(res.status, 200, icon.src);
    assert.equal(res.headers.get('content-type'), 'image/png');
    const info = pngInfo(res.buf);
    assert.equal(`${info.width}x${info.height}`, icon.sizes, icon.src);
  }
});

test('manifest keeps app identity, removes stale claims and updates icons, colors and shortcuts', async t => {
  const app = await listen();
  t.after(() => app.close());
  const res = await get(app.origin, '/manifest.webmanifest');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /application\/manifest\+json/);
  const manifest = JSON.parse(res.text);
  assert.equal(manifest.name, 'SdabNovel');
  assert.equal(manifest.short_name, 'SdabNovel');
  assert.equal(manifest.id, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.lang, 'km');
  assert.equal(manifest.dir, 'ltr');
  assert.equal(manifest.background_color, '#15130F');
  assert.equal(manifest.theme_color, '#15130F');
  assert.equal(manifest.description, KM['meta.description']);
  assert.equal(/៣៩|\b39\b|sample|គំរូ/i.test(manifest.description), false, 'no stale fixed book count or sample-only copy');
  assert.deepEqual(manifest.icons.map(i => [i.src, i.sizes, i.purpose]), [
    ['assets/icons/icon-192-v3.png', '192x192', 'any'],
    ['assets/icons/icon-512-v3.png', '512x512', 'any'],
    ['assets/icons/maskable-512-v3.png', '512x512', 'maskable']
  ]);
  assert.equal(manifest.shortcuts.length, 3);
  assert.deepEqual(manifest.shortcuts.map(s => s.url), ['./?view=shorts', './?view=library', './?view=community']);
  for (const shortcut of manifest.shortcuts) {
    assert.equal(shortcut.icons[0].src, 'assets/icons/icon-192-v3.png');
    assert.ok(KHMER_RE.test(shortcut.name), 'shortcut name localized for manifest lang km');
    assert.ok(shortcut.description && shortcut.description.trim());
  }
  assert.equal(manifest.screenshots.length, 2);
  for (const shot of manifest.screenshots) assert.equal(existsSync(resolve(ROOT, shot.src)), true, shot.src);
});

test('legal pages publish their own metadata while private, query and API routes stay out of indexing', async t => {
  const app = await listen();
  t.after(() => app.close());
  const legalPages = [
    ['privacy', 'https://sdabnovel.com/privacy'],
    ['terms', 'https://sdabnovel.com/terms'],
    ['support', 'https://sdabnovel.com/support'],
    ['refund', 'https://sdabnovel.com/refund']
  ];
  for (const [page, url] of legalPages) {
    const res = await get(app.origin, '/' + page);
    assert.equal(res.status, 200, page);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.equal(/noindex/i.test(res.headers.get('x-robots-tag') || ''), false, `${page} is indexable`);
    const html = res.text;
    assert.match(html, /<html[^>]*\blang="en"/i);
    const title = titleOf(html);
    assert.equal(title.text, EN[`legal.${page}.metaTitle`], `${page} static title matches en dictionary`);
    assert.equal(oneMeta(html, 'name', 'description'), EN[`legal.${page}.metaDescription`], `${page} description matches en dictionary`);
    assert.ok(KHMER_RE.test(KM[`legal.${page}.metaDescription`]), `${page} has Khmer metaDescription`);
    assertSharedHead(html, { pageUrl: url });
    assert.equal(oneMeta(html, 'property', 'og:locale'), 'en_US');
    assert.equal(oneMeta(html, 'property', 'og:title'), EN[`legal.${page}.metaTitle`]);
    assert.equal(oneMeta(html, 'property', 'og:description'), EN[`legal.${page}.metaDescription`]);
    assert.equal(oneMeta(html, 'name', 'twitter:title'), EN[`legal.${page}.metaTitle`]);
    assert.equal(oneMeta(html, 'name', 'twitter:description'), EN[`legal.${page}.metaDescription`]);
    // .html duplicate keeps the clean-path canonical.
    const duplicate = await get(app.origin, `/${page}.html`);
    assert.equal(duplicate.status, 200);
    assert.equal(oneLink(duplicate.text, 'canonical').href, url);
  }
  // Query state and duplicate paths canonicalize to the public page and stay noindex.
  const queryRoot = await get(app.origin, '/?view=profile');
  assert.equal(queryRoot.headers.get('x-robots-tag'), 'noindex, follow');
  assert.equal(oneLink(queryRoot.text, 'canonical').href, 'https://sdabnovel.com/');
  const queryLegal = await get(app.origin, '/terms?lang=km');
  assert.equal(queryLegal.headers.get('x-robots-tag'), 'noindex, follow');
  assert.equal(oneLink(queryLegal.text, 'canonical').href, 'https://sdabnovel.com/terms');

  // Payment / success / demo pages are noindex at both header and meta level.
  const success = await get(app.origin, '/payment/success?order=00000000-0000-4000-8000-000000000000');
  assert.equal(success.status, 200);
  assert.equal(success.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(oneMeta(success.text, 'name', 'robots'), 'noindex, nofollow');
  assert.equal(metaAll(success.text, 'property', 'og:title').length, 0, 'success page does not expose open graph metadata');
  assert.ok(success.text.includes('href="/assets/icons/favicon-v3.svg"'));
  for (const p of ['/success.html', '/demo.html']) {
    const r = await get(app.origin, p);
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow', p);
  }
  // API responses (including errors) never get indexed.
  for (const p of ['/api/health', '/api/session', '/api/catalog', '/api/does-not-exist']) {
    const r = await get(app.origin, p);
    assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow', p);
  }
  // Public clean pages are not blocked.
  for (const p of ['/', '/privacy', '/terms', '/support', '/refund']) {
    const r = await get(app.origin, p);
    assert.equal(/noindex/i.test(r.headers.get('x-robots-tag') || ''), false, p);
  }
});

test('robots.txt and sitemap.xml are valid, public-only and consistent with clean URLs', async t => {
  const app = await listen();
  t.after(() => app.close());
  const robots = await get(app.origin, '/robots.txt');
  assert.equal(robots.status, 200);
  assert.equal(robots.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.match(robots.headers.get('cache-control') || '', /public, max-age=3600/);
  // Cloudflare Content Signals Policy served before the origin had robots.txt stays preserved verbatim.
  assert.ok(robots.text.startsWith('# As a condition of accessing this website, you agree to abide by the following\n# content signals:\n'));
  assert.ok(robots.text.includes('# ai-input: inputting content into one or more AI models'));
  assert.ok(robots.text.includes('# ai-train: training or fine-tuning AI models.\n'));
  assert.ok(robots.text.includes('# AND RELATED RIGHTS IN THE DIGITAL SINGLE MARKET.\n'));
  const policyEnd = robots.text.indexOf('# AND RELATED RIGHTS IN THE DIGITAL SINGLE MARKET.\n') + '# AND RELATED RIGHTS IN THE DIGITAL SINGLE MARKET.\n'.length;
  const policy = robots.text.slice(0, policyEnd);
  assert.equal(Buffer.byteLength(policy, 'utf8'), 1248, 'Cloudflare content-signals policy block kept intact');
  assert.match(robots.text, /^User-agent: \*$/m);
  assert.match(robots.text, /^Allow: \/$/m);
  for (const rule of ['/api/', '/payment/', '/success', '/demo.html', '/*?']) {
    assert.ok(robots.text.includes(`Disallow: ${rule}`), `robots disallows ${rule}`);
  }
  assert.equal(/^Disallow: \/\s*$/m.test(robots.text), false, 'robots.txt does not block the public site');
  assert.ok(robots.text.includes('Sitemap: https://sdabnovel.com/sitemap.xml'));
  const robotsHead = await get(app.origin, '/robots.txt', { method: 'HEAD' });
  assert.equal(robotsHead.status, 200);

  const sitemap = await get(app.origin, '/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.equal(sitemap.headers.get('content-type'), 'application/xml; charset=utf-8');
  assert.match(sitemap.headers.get('cache-control') || '', /public, max-age=3600/);
  assert.match(sitemap.text, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap.text, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const locs = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(locs, [
    'https://sdabnovel.com/',
    'https://sdabnovel.com/privacy',
    'https://sdabnovel.com/terms',
    'https://sdabnovel.com/support',
    'https://sdabnovel.com/refund'
  ]);
  assert.equal(new Set(locs).size, locs.length, 'no duplicate sitemap URLs');
  for (const loc of locs) {
    assert.equal(/\/payment|\/success|\/api\/|\/demo|\?/.test(loc), false, `private route kept out: ${loc}`);
    const path = new URL(loc).pathname;
    const res = await get(app.origin, path);
    assert.equal(res.status, 200, `sitemap route ${path} resolves`);
    assert.equal(res.headers.get('x-robots-tag') || '', '');
  }
  const sitemapHead = await get(app.origin, '/sitemap.xml', { method: 'HEAD' });
  assert.equal(sitemapHead.status, 200);
});

test('service worker v317 precaches only existing new brand assets and keeps local reader data untouched', () => {
  const sw = readText('sw.js');
  const appJs = readText('app.js');
  const cacheVersion = /const CACHE\s*=\s*["']sdabnovel-(v\d+)["']/.exec(sw);
  const appVersion = /const APP_VERSION\s*=\s*["'](v\d+)["']/.exec(appJs);
  assert.equal(cacheVersion[1], 'v317');
  assert.equal(appVersion[1], 'v317');
  assert.equal(sw.includes('sdabnovel-v316'), false);
  for (const asset of ['assets/icons/icon-192-v3.png', 'assets/icons/icon-512-v3.png', 'assets/icons/maskable-512-v3.png', 'assets/icons/apple-touch-icon-v3.png', 'assets/icons/favicon-v3.svg', 'favicon.ico', 'assets/icons/sdab-mark.svg']) {
    assert.ok(sw.includes(`"${asset}"`), `sw precaches ${asset}`);
  }
  for (const stale of ['icon-192-v2.png', 'icon-512-v2.png', 'maskable-512-v2.png', 'apple-touch-icon-v2.png', 'brand.svg', 'favicon.svg']) {
    assert.equal(sw.includes(`"assets/icons/${stale}"`), false, `sw drops ${stale}`);
  }
  // Every EXTRA asset resolves to a real file (root /favicon.ico maps to assets/icons/favicon.ico).
  const extraBlock = /const EXTRA\s*=\s*\[([\s\S]*?)\];/.exec(sw);
  assert.ok(extraBlock);
  const entries = [...extraBlock[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
  assert.ok(entries.length > 50);
  for (const entry of entries) {
    const rel = entry === 'favicon.ico' ? 'assets/icons/favicon.ico' : entry;
    assert.equal(existsSync(resolve(ROOT, rel)), true, `precached asset missing: ${entry}`);
  }
  // Safe migration: old caches are deleted on activate, but user state in localStorage is never cleared.
  assert.match(sw, /caches\.keys\(\)[\s\S]*caches\.delete\(key\)/);
  assert.match(sw, /key !== CACHE/);
  assert.match(sw, /self\.skipWaiting\(\)/);
  assert.match(sw, /self\.clients\.claim\(\)/);
  assert.equal(/localStorage\.clear|indexedDB\.deleteDatabase|caches\.delete\(CACHE\)/.test(sw), false, 'service worker migration preserves reader preferences and libraries');
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)/);
});

test('EN/KM dictionary copy matches the approved metadata wording and locale tags follow language switches', async () => {
  assert.equal(EN['meta.title'], 'SdabNovel | Khmer Audiobooks & Novels');
  assert.equal(EN['meta.description'], 'Discover Khmer audiobooks and novels. Explore stories, listen to available chapters, and keep your personal reading library.');
  assert.equal(KM['meta.title'], 'SdabNovel | ស្តាប់ និងអានប្រលោមលោក');
  assert.equal(KM['meta.description'], 'ស្វែងរកប្រលោមលោក និងសៀវភៅជាភាសាខ្មែរ ស្តាប់ជំពូកដែលមាន និងរក្សាទុករឿងដែលអ្នកចូលចិត្ត។');
  assert.ok(KHMER_RE.test(EN['meta.description']) === false);
  assert.ok(KHMER_RE.test(KM['meta.description']));
  assert.ok(EN['meta.ogAlt'] && KM['meta.ogAlt'] && KHMER_RE.test(KM['meta.ogAlt']));
  for (const page of ['privacy', 'terms', 'support', 'refund']) {
    assert.ok(EN[`legal.${page}.metaDescription`] && EN[`legal.${page}.metaDescription`].length > 40, `${page} EN metaDescription`);
    assert.ok(KM[`legal.${page}.metaDescription`] && KHMER_RE.test(KM[`legal.${page}.metaDescription`]), `${page} KM metaDescription`);
  }
  // No unsupported "all content free / every book playable" claims in copy.
  const allCopy = [EN['meta.description'], KM['meta.description'], EN['meta.title'], KM['meta.title']].join('\n');
  assert.equal(/all (?:content|books|chapters) (?:are )?free|every (?:book|title) has (?:audio|chapters)|100% free/i.test(allCopy), false);

  // Locale meta tags follow setLanguage() so UI, html lang, title/description and OG stay in sync.
  const metaLocale = { content: '', setAttribute(k, v) { this.content = v; } };
  const metaAlt = { content: '', setAttribute(k, v) { this.content = v; } };
  const fakeRoot = { lang: 'km', dir: 'ltr', setAttribute(k, v) { if (k === 'lang') this.lang = v; } };
  const previousDocument = globalThis.document;
  globalThis.document = {
    documentElement: fakeRoot,
    querySelectorAll(selector) {
      if (selector === 'meta[property="og:locale"]') return [metaLocale];
      if (selector === 'meta[property="og:locale:alternate"]') return [metaAlt];
      return [];
    },
    dispatchEvent() { return true; }
  };
  try {
    const i18n = await import('../../i18n/index.mjs');
    i18n.setLanguage('en', { persist: false });
    assert.equal(fakeRoot.lang, 'en');
    assert.equal(metaLocale.content, 'en_US');
    assert.equal(metaAlt.content, 'km_KH');
    i18n.setLanguage('km', { persist: false });
    assert.equal(fakeRoot.lang, 'km');
    assert.equal(metaLocale.content, 'km_KH');
    assert.equal(metaAlt.content, 'en_US');
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

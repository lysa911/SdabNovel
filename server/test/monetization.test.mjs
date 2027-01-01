import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../index.mjs';
import { provision } from '../../scripts/setup-directus.mjs';
import { planImport } from '../../scripts/import-novel.mjs';
import { start, client } from './khqrpay-test-utils.mjs';

const uid = '11111111-1111-4111-8111-111111111111';
const cover = '22222222-2222-4222-8222-222222222222';
const chapter = (number, price = 60) => ({
  id: number,
  novel: 1,
  number,
  title: 'Chapter ' + number,
  duration: 20,
  price,
  audio: uid,
  has_text: true,
  status: 'published',
});
const novel = {
  id: 1,
  slug: 'premium-novel',
  title: 'Premium <novel>',
  author: 'Original author',
  description: 'A test novel.',
  tags: ['Adventure'],
  color: '#685443',
  book_price: 100,
  cover,
  status: 'published',
};

test('end-to-end CMS, paid chapter gating, legacy entitlements, active Monthly Pass, range, restart, unpublish', async t => {
  let novels = [novel, { ...novel, id: 2, slug: 'draft-novel', status: 'draft' }];
  let chapters = [chapter(1, 0), chapter(2), chapter(3), { ...chapter(4), status: 'draft' }];
  const bytes = Buffer.from('0123456789');
  let cmsAvailable = true;
  const upstream = await start(
    createServer((req, res) => {
      const u = new URL(req.url, 'http://localhost');
      if (!cmsAvailable) {
        res.writeHead(503);
        return res.end();
      }
      if (req.headers.authorization !== 'Bearer cms-test-token') {
        res.writeHead(403);
        return res.end();
      }
      if (u.pathname === '/assets/' + uid) {
        res.writeHead(req.headers.range ? 206 : 200, {
          'Content-Type': 'audio/mpeg',
          'Content-Length': req.headers.range ? 3 : bytes.length,
          ...(req.headers.range ? { 'Content-Range': 'bytes 0-2/10' } : {}),
        });
        return res.end(req.method === 'HEAD' ? undefined : req.headers.range ? bytes.subarray(0, 3) : bytes);
      }
      if (u.pathname === '/assets/' + cover) {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        return res.end('cover');
      }
      res.setHeader('Content-Type', 'application/json');
      const rows =
        u.pathname === '/items/sdab_novels'
          ? novels
          : u.pathname === '/items/sdab_chapters'
            ? chapters
            : u.pathname.startsWith('/items/sdab_chapters/')
              ? { status: 'published', transcript: 'Original licensed text' }
              : null;
      res.end(JSON.stringify({ data: rows }));
    })
  );
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-access-'));
  const dbPath = join(tmp, 'app.sqlite');
  const options = {
    dbPath,
    cmsOptions: { url: upstream.url, token: 'cms-test-token', ttl: 0 },
    paymentOptions: { secretKey: '', webhookSecret: '' },
  };
  let app = await start(createApp(options));
  t.after(async () => {
    if (app.server.listening) await app.close();
    await upstream.close();
    rmSync(tmp, { recursive: true, force: true });
  });
  let a = client(app.url);
  let b = client(app.url);
  const guest = client(app.url);
  const register = (c, email) => c('/api/auth/register', { method: 'POST', data: { email, password: 'strong-password-12345' } });
  const regA = await register(a, 'a@example.test');
  const regB = await register(b, 'b@example.test');
  assert.equal(regA.status, 201);
  assert.equal(regB.status, 201);
  const userIdA = regA.body.user.id;
  const userIdB = regB.body.user.id;

  let result = await guest('/api/catalog');
  let book = result.body.books.find(x => x.slug === novel.slug);
  assert.equal(book.chapters.length, 3);
  assert.deepEqual(book.chapters.map(c => c.paid), [false, true, true]);
  assert.equal(book.chapters.some(c => 'price' in c), false);
  assert.equal('bookPrice' in book, false);
  assert.equal('book_price' in book, false);
  assert.equal(book.coverUrl, '/api/covers/premium-novel');
  assert(!JSON.stringify(result.body).includes(uid));
  assert(!result.body.books.some(x => x.slug === 'draft-novel'));
  assert.equal((await guest(book.coverUrl)).status, 200);
  assert.equal((await guest('/api/media/premium-novel/1')).status, 200);
  assert.equal((await guest('/api/media/premium-novel/2')).status, 401);
  assert.equal((await a('/api/media/premium-novel/2', { method: 'HEAD' })).status, 402);
  assert.equal((await a('/api/media/premium-novel/2', { headers: { Range: 'bytes=0-2' } })).status, 402);
  assert.equal((await a('/api/text/premium-novel/2')).status, 402);
  assert.equal((await a('/api/books/premium-novel/listens', { method: 'POST', data: { chapter: 2 } })).status, 402);

  // Coin wallet and purchase APIs are removed; subscription snapshot has no coin pricing fields.
  assert.equal((await guest('/api/wallet')).status, 404);
  assert.equal((await a('/api/wallet')).status, 404);
  assert.equal((await a('/api/purchases', { method: 'POST', data: { slug: novel.slug, chapter: 2, expectedPrice: 60 } })).status, 404);
  const subEmpty = (await a('/api/subscription')).body;
  assert.equal(subEmpty.paymentMode, 'disabled');
  assert.equal(subEmpty.subscriptionPlan.eligibleBooks.some(x => 'bookPrice' in x || 'minPaidChapterPrice' in x || 'maxPaidChapterPrice' in x), false);
  assert.equal('coinRate' in subEmpty.subscriptionPlan.pricingPolicy, false);
  assert.equal('preservesCoinBalancesAndPermanentPurchases' in subEmpty.subscriptionPlan.refundPolicy, false);

  const accessBefore = (await a('/api/books/premium-novel/access')).body;
  assert.equal(accessBefore.passEligible, true);
  assert.equal(accessBefore.passActive, false);
  assert.equal(accessBefore.passExpiresAt, null);
  assert.equal('bookOwned' in accessBefore, false);
  assert.equal('bookPrice' in accessBefore, false);
  assert.deepEqual(accessBefore.chapters, [
    { no: 1, unlocked: true, viaPass: false },
    { no: 2, unlocked: false, viaPass: false },
    { no: 3, unlocked: false, viaPass: false },
  ]);

  // Legacy permanent entitlements stay read-only and are honored for prior purchasers.
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  try {
    db.prepare('INSERT INTO entitlements(user_id,slug,chapter,coins,created) VALUES(?,?,?,?,?)').run(userIdA, novel.slug, 2, 60, Date.now());
    const accessLegacyChapter = (await a('/api/books/premium-novel/access')).body;
    assert.equal(accessLegacyChapter.passActive, false);
    assert.deepEqual(accessLegacyChapter.chapters, [
      { no: 1, unlocked: true, viaPass: false },
      { no: 2, unlocked: true, viaPass: false },
      { no: 3, unlocked: false, viaPass: false },
    ]);
    assert.equal((await a('/api/media/premium-novel/2', { method: 'HEAD' })).status, 200);
    const stream = await a('/api/media/premium-novel/2', { headers: { Range: 'bytes=0-2' } });
    assert.equal(stream.status, 206);
    assert.equal(stream.body.toString(), '012');
    assert.match(stream.headers.get('cache-control'), /no-store/);
    assert.equal((await a('/api/text/premium-novel/2')).body.text, 'Original licensed text');
    assert.equal((await a('/api/books/premium-novel/listens', { method: 'POST', data: { chapter: 2 } })).status, 200);
    assert.equal((await b('/api/media/premium-novel/2')).status, 402);

    // A legacy whole-novel entitlement (chapter 0) also covers chapters published later.
    db.prepare('INSERT INTO entitlements(user_id,slug,chapter,coins,created) VALUES(?,?,?,?,?)').run(userIdA, novel.slug, 0, 100, Date.now());
    chapters = [...chapters.filter(c => c.number !== 4), chapter(4)];
    assert.equal((await a('/api/media/premium-novel/4')).status, 200);
    assert.equal((await b('/api/media/premium-novel/4')).status, 402);

    // An active Monthly Pass unlocks every paid chapter for its holder without legacy rows.
    const now = Date.now();
    db.prepare(
      `INSERT INTO subscriptions(user_id,plan_id,status,started_at,expires_at,revoked_at,last_order_id,updated_at)
       VALUES(?, 'monthly-pass', 'active', ?, ?, NULL, NULL, ?)`
    ).run(userIdB, now, now + 30 * 24 * 60 * 60 * 1000, now);
  } finally {
    db.close();
  }
  const accessPass = (await b('/api/books/premium-novel/access')).body;
  assert.equal(accessPass.passEligible, true);
  assert.equal(accessPass.passActive, true);
  assert(Number.isFinite(accessPass.passExpiresAt));
  assert.deepEqual(accessPass.chapters, [
    { no: 1, unlocked: true, viaPass: false },
    { no: 2, unlocked: true, viaPass: true },
    { no: 3, unlocked: true, viaPass: true },
    { no: 4, unlocked: true, viaPass: true },
  ]);
  assert.equal((await b('/api/media/premium-novel/3')).status, 200);
  const passStream = await b('/api/media/premium-novel/3', { headers: { Range: 'bytes=0-2' } });
  assert.equal(passStream.status, 206);
  assert.equal(passStream.body.toString(), '012');
  assert.equal((await b('/api/text/premium-novel/3')).body.text, 'Original licensed text');
  assert.equal((await b('/api/books/premium-novel/listens', { method: 'POST', data: { chapter: 3 } })).status, 200);

  // Legacy entitlement and active pass access survive a restart.
  await app.close();
  app = await start(createApp(options));
  a = client(app.url);
  b = client(app.url);
  assert.equal(
    (await a('/api/auth/login', { method: 'POST', data: { email: 'a@example.test', password: 'strong-password-12345' } })).status,
    200
  );
  assert.equal(
    (await b('/api/auth/login', { method: 'POST', data: { email: 'b@example.test', password: 'strong-password-12345' } })).status,
    200
  );
  assert.equal((await a('/api/wallet')).status, 404);
  assert.equal((await a('/api/media/premium-novel/4')).status, 200);
  assert.equal((await b('/api/media/premium-novel/3')).status, 200);
  assert.equal((await b('/api/media/premium-novel/4')).status, 200);

  // CMS outage is a 503; removing the novel yields 404.
  cmsAvailable = false;
  assert.equal((await a('/api/media/premium-novel/4')).status, 503);
  cmsAvailable = true;
  novels = [];
  assert.equal((await a('/api/media/premium-novel/4')).status, 404);
});

test('retired top-up and legacy payment routes are gone in disabled mode and no orders are created', async t => {
  const app = await start(
    createApp({
      dbPath: ':memory:',
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secretKey: '', webhookSecret: '' },
    })
  );
  t.after(() => app.close());
  const c = client(app.url);
  assert.equal(
    (await c('/api/auth/register', { method: 'POST', data: { email: 'reader@example.test', password: 'long-password-123' } })).status,
    201
  );
  assert.equal((await c('/api/wallet')).status, 404);
  assert.equal((await c('/api/purchases', { method: 'POST', data: {} })).status, 404);
  const sub = (await c('/api/subscription')).body;
  assert.equal(sub.paymentsEnabled, false);
  assert.equal(sub.paymentMode, 'disabled');
  assert.equal(sub.subscriptionPlan.amountCents, 200);
  assert.equal(sub.orders.length, 0);
  assert.equal('bookPrice' in sub.subscriptionPlan, false);
  assert.equal('minPaidChapterPrice' in sub.subscriptionPlan, false);
  assert.equal('maxPaidChapterPrice' in sub.subscriptionPlan, false);
  assert.equal('coinRate' in sub.subscriptionPlan.pricingPolicy, false);
  assert.equal('permanentChapterUnlock' in sub.subscriptionPlan.pricingPolicy, false);
  assert.equal('permanentNovelBundle' in sub.subscriptionPlan.pricingPolicy, false);
  assert.equal('preservesCoinBalancesAndPermanentPurchases' in sub.subscriptionPlan.refundPolicy, false);

  assert.equal((await c('/api/wallet/topups', { method: 'POST', data: { packageId: 'starter' } })).status, 404);
  assert.equal((await c('/api/wallet/topups/order-1/claim', { method: 'POST', data: { transactionRef: 'ABC123' } })).status, 404);
  assert.equal((await c('/api/payment/webhook', { method: 'POST', data: { status: 'settled' } })).status, 404);
  assert.equal(
    (await c('/api/purchases', { method: 'POST', data: { slug: 'lantern-at-dawn', chapter: 2, expectedPrice: 60 } })).status,
    404
  );
  assert.equal((await c('/api/subscription/orders', { method: 'POST', data: {} })).status, 503);
  assert.equal((await c('/api/wallet')).status, 404);
});

test('Directus schema provisioner is additive and repeatable (mock API)', async () => {
  const collections = [];
  const relations = [];
  const mock = async (path, opts) => {
    if (path === '/collections' && !opts) return collections;
    if (path === '/collections') {
      collections.push(opts.data);
      return opts.data;
    }
    if (path.startsWith('/fields/')) return collections.find(c => c.collection === path.split('/').at(-1)).fields;
    if (path === '/relations' && !opts) return relations;
    if (path === '/relations') {
      relations.push(opts.data);
      return opts.data;
    }
    throw Error(path);
  };
  await provision(mock);
  await provision(mock);
  assert.equal(collections.length, 2);
  assert.equal(relations.length, 3);
  const novelFields = collections.find(c => c.collection === 'sdab_novels').fields;
  const chapterFields = collections.find(c => c.collection === 'sdab_chapters').fields;
  assert.equal(novelFields.some(f => f.field === 'book_price'), false);
  const priceField = chapterFields.find(f => f.field === 'price');
  assert(priceField);
  assert.equal(/coin/i.test(JSON.stringify(priceField)), false);
  assert(chapterFields.some(f => f.field === 'audio' && f.meta.interface === 'file'));
});

test('bulk importer orders actual audio, probes duration and detects duplicates', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-import-'));
  try {
    const sample = new URL('../demo-media/chapter-1.mp3', import.meta.url);
    copyFileSync(sample, join(tmp, '002 - second.mp3'));
    copyFileSync(sample, join(tmp, '001 - first.mp3'));
    writeFileSync(join(tmp, '001 - first.txt'), 'Original transcript');
    const rows = await planImport(tmp);
    assert.deepEqual(rows.map(r => r.number), [1, 2]);
    assert(rows[0].duration > 0);
    assert.equal(rows[0].transcript, 'Original transcript');
    copyFileSync(sample, join(tmp, '1 - duplicate.mp3'));
    await assert.rejects(planImport(tmp), /duplicate/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

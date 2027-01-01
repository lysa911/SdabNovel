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

function seedCoins(dbPath, userId, delta, ref) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  try {
    const existing = db.prepare('SELECT balance FROM wallets WHERE user_id=?').get(userId);
    const next = (existing?.balance ?? 0) + delta;
    if (existing) {
      db.prepare('UPDATE wallets SET balance=? WHERE user_id=?').run(next, userId);
    } else {
      db.prepare('INSERT INTO wallets(user_id,balance) VALUES(?,?)').run(userId, next);
    }
    db.prepare('INSERT INTO wallet_ledger VALUES(?,?,?,?,?,?,?)').run(
      'seed-' + ref,
      userId,
      delta,
      next,
      'topup',
      'payment:' + ref,
      Date.now()
    );
  } finally {
    db.close();
  }
}

test('end-to-end CMS, coin wallet purchases, chapter/bundle access, range, restart, unpublish', async t => {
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
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-wallet-'));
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
  await register(b, 'b@example.test');
  assert.equal(regA.status, 201);
  const userIdA = regA.body.user.id;

  let result = await guest('/api/catalog');
  let book = result.body.books.find(x => x.slug === novel.slug);
  assert.equal(book.chapters.length, 3);
  assert.equal(book.chapters[1].price, 60);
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
  assert.equal((await guest('/api/wallet')).status, 401);
  const walletEmpty = (await a('/api/wallet')).body;
  assert.equal(walletEmpty.balance, 0);
  assert.equal(walletEmpty.paymentMode, 'disabled');
  assert.deepEqual(walletEmpty.packages, []);
  assert.equal('orders' in walletEmpty, false);

  const buy = (c, ch, expectedPrice) => c('/api/purchases', { method: 'POST', data: { slug: novel.slug, chapter: ch, expectedPrice } });
  assert.equal((await buy(a, 2, 60)).status, 402);
  assert.equal((await buy(a, 2, 0)).status, 409);

  // Seed 100 coins directly into the preserved coin wallet (top-up routes are retired).
  seedCoins(dbPath, userIdA, 100, 'seed-a-1');
  assert.equal((await a('/api/wallet')).body.balance, 100);
  assert.equal((await b('/api/wallet')).body.balance, 0);
  assert.equal((await a('/api/wallet')).body.transactions.length, 1);

  // Two concurrent attempts for the same chapter plus one for the other chapter exceed the 100-coin balance.
  const attempts = await Promise.all([buy(a, 2, 60), buy(a, 2, 60), buy(a, 3, 60)]);
  assert.equal(attempts.filter(x => x.status === 402).length, 1);
  assert.equal((await a('/api/wallet')).body.balance, 40);
  const access = (await a('/api/books/premium-novel/access')).body;
  const unlocked = access.chapters.find(c => c.no > 1 && c.unlocked).no;
  const stream = await a('/api/media/premium-novel/' + unlocked, { headers: { Range: 'bytes=0-2' } });
  assert.equal(stream.status, 206);
  assert.equal(stream.body.toString(), '012');
  assert.match(stream.headers.get('cache-control'), /no-store/);
  assert.equal((await a('/api/text/premium-novel/' + unlocked)).body.text, 'Original licensed text');
  assert.equal((await b('/api/media/premium-novel/' + unlocked)).status, 402);

  // Top up another 100 coins and permanently unlock the whole novel bundle.
  seedCoins(dbPath, userIdA, 100, 'seed-a-2');
  assert.equal((await a('/api/wallet')).body.balance, 140);
  assert.equal((await buy(a, 0, 100)).body.balance, 40);
  assert.equal((await buy(a, 0, 100)).body.alreadyOwned, true);
  chapters = [...chapters.filter(c => c.number !== 4), chapter(4)];
  assert.equal((await a('/api/media/premium-novel/4')).status, 200);
  assert.equal((await b('/api/media/premium-novel/4')).status, 402);

  // Balance and access survive a restart.
  await app.close();
  app = await start(createApp(options));
  a = client(app.url);
  assert.equal(
    (await a('/api/auth/login', { method: 'POST', data: { email: 'a@example.test', password: 'strong-password-12345' } })).status,
    200
  );
  assert.equal((await a('/api/wallet')).body.balance, 40);
  assert.equal((await a('/api/media/premium-novel/4')).status, 200);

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
  const wallet = (await c('/api/wallet')).body;
  assert.equal(wallet.paymentsEnabled, false);
  assert.equal(wallet.paymentMode, 'disabled');
  assert.equal(wallet.balance, 0);
  assert.deepEqual(wallet.packages, []);
  assert.equal('orders' in wallet, false);
  const sub = (await c('/api/subscription')).body;
  assert.equal(sub.paymentMode, 'disabled');
  assert.equal(sub.subscriptionPlan.amountCents, 200);
  assert.equal(sub.orders.length, 0);

  assert.equal((await c('/api/wallet/topups', { method: 'POST', data: { packageId: 'starter' } })).status, 404);
  assert.equal((await c('/api/wallet/topups/order-1/claim', { method: 'POST', data: { transactionRef: 'ABC123' } })).status, 404);
  assert.equal((await c('/api/payment/webhook', { method: 'POST', data: { status: 'settled' } })).status, 404);
  assert.equal((await c('/api/subscription/orders', { method: 'POST', data: {} })).status, 503);
  assert.equal((await c('/api/wallet')).body.balance, 0);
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
  assert(collections[1].fields.some(f => f.field === 'audio' && f.meta.interface === 'file'));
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

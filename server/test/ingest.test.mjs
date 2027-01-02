import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../index.mjs';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

function makeWav(seconds, sampleRate = 8000) {
  const samples = Math.max(1, Math.round(seconds * sampleRate));
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) data.writeInt16LE((i * 17) % 32767, i * 2);
  const out = Buffer.alloc(44 + data.length);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + data.length, 4);
  out.write('WAVE', 8, 'ascii');
  out.write('fmt ', 12, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(data.length, 40);
  data.copy(out, 44);
  return out;
}

async function listen(options) {
  const server = createApp(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  return {
    server,
    origin,
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function jsonResponse(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function startMockDirectus() {
  const tokens = new Set(['cms-read-token', 'session-token']);
  const state = {
    novels: new Map(),
    chapters: new Map(),
    files: new Map(),
    nextId: 1,
    nextFileId: 1,
    rejectOptional: true,
    loginCalls: 0,
    uploads: [],
    deletedFiles: [],
    requests: [],
  };
  const nextUuid = () => '00000000-0000-4000-8000-' + String(state.nextFileId++).padStart(12, '0');
  const hasOptional = (value) =>
    value && typeof value === 'object' && ['title_km', 'description_km', 'synopsis_km', 'tags_km'].some((key) => key in value);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const raw = await readBody(req);
    const auth = req.headers.authorization || '';
    state.requests.push({ method: req.method, path: url.pathname, auth });

    if (url.pathname === '/auth/login' && req.method === 'POST') {
      state.loginCalls += 1;
      const body = JSON.parse(raw.toString('utf8') || '{}');
      if (body.email !== 'admin@example.test' || body.password !== 'admin-password-123') {
        return jsonResponse(res, 401, { errors: [{ message: 'Invalid credentials' }] });
      }
      return jsonResponse(res, 200, { data: { access_token: 'session-token', expires: 3600000 } });
    }
    if (!tokens.has(auth.replace(/^Bearer\s+/i, ''))) {
      return jsonResponse(res, 403, { errors: [{ message: 'Forbidden' }] });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/assets/')) {
      const id = url.pathname.slice('/assets/'.length);
      const file = state.files.get(id);
      if (!file) return jsonResponse(res, 404, { errors: [{ message: 'Not found' }] });
      const headers = { 'Content-Type': file.mime, 'Accept-Ranges': 'bytes' };
      const range = req.headers.range;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match) {
          res.writeHead(416);
          return res.end();
        }
        let start = match[1] ? Number(match[1]) : 0;
        let end = match[2] ? Number(match[2]) : file.bytes.length - 1;
        if (!match[1]) {
          start = Math.max(0, file.bytes.length - Number(match[2]));
          end = file.bytes.length - 1;
        }
        end = Math.min(end, file.bytes.length - 1);
        const chunk = file.bytes.subarray(start, end + 1);
        res.writeHead(206, {
          ...headers,
          'Content-Range': `bytes ${start}-${end}/${file.bytes.length}`,
          'Content-Length': chunk.length,
        });
        return res.end(chunk);
      }
      res.writeHead(200, { ...headers, 'Content-Length': file.bytes.length });
      return res.end(file.bytes);
    }

    if (req.method === 'POST' && url.pathname === '/files') {
      const form = await new Request('http://mock/upload', {
        method: 'POST',
        headers: { 'content-type': req.headers['content-type'] },
        body: raw,
      }).formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') return jsonResponse(res, 400, { errors: [{ message: 'file required' }] });
      const bytes = Buffer.from(await file.arrayBuffer());
      const id = nextUuid();
      const record = { id, bytes, mime: file.type || 'application/octet-stream', name: file.name || 'upload' };
      state.files.set(id, record);
      state.uploads.push(record);
      return jsonResponse(res, 200, { data: { id } });
    }
    const fileDelete = /^\/files\/([^/]+)$/.exec(url.pathname);
    if (req.method === 'DELETE' && fileDelete) {
      const id = decodeURIComponent(fileDelete[1]);
      state.files.delete(id);
      state.deletedFiles.push(id);
      return jsonResponse(res, 200, { data: null });
    }

    if (url.pathname === '/items/sdab_novels' && req.method === 'GET') {
      if (state.rejectOptional && (url.searchParams.get('fields') || '').includes('title_km')) {
        return jsonResponse(res, 400, { errors: [{ message: 'Unknown field title_km' }] });
      }
      const slugEq = url.searchParams.get('filter[slug][_eq]');
      const statusEq = url.searchParams.get('filter[status][_eq]');
      let rows = [...state.novels.values()];
      if (slugEq !== null) rows = rows.filter((row) => row.slug === slugEq);
      if (statusEq !== null) rows = rows.filter((row) => row.status === statusEq);
      return jsonResponse(res, 200, { data: rows });
    }
    if (url.pathname === '/items/sdab_novels' && req.method === 'POST') {
      const body = JSON.parse(raw.toString('utf8'));
      if (state.rejectOptional && hasOptional(body)) {
        return jsonResponse(res, 400, { errors: [{ message: 'Unknown optional Khmer field' }] });
      }
      if ([...state.novels.values()].some((row) => row.slug === body.slug)) {
        return jsonResponse(res, 400, { errors: [{ message: 'Duplicate slug' }] });
      }
      const stored = { id: state.nextId++, ...body };
      state.novels.set(stored.id, stored);
      return jsonResponse(res, 200, { data: stored });
    }
    const novelMatch = /^\/items\/sdab_novels\/([^/]+)$/.exec(url.pathname);
    if (novelMatch && req.method === 'PATCH') {
      const id = Number(decodeURIComponent(novelMatch[1]));
      const existing = state.novels.get(id);
      if (!existing) return jsonResponse(res, 404, { errors: [{ message: 'Not found' }] });
      const body = JSON.parse(raw.toString('utf8'));
      if (state.rejectOptional && hasOptional(body)) {
        return jsonResponse(res, 400, { errors: [{ message: 'Unknown optional Khmer field' }] });
      }
      const updated = { ...existing, ...body, id };
      state.novels.set(id, updated);
      return jsonResponse(res, 200, { data: updated });
    }

    if (url.pathname === '/items/sdab_chapters' && req.method === 'GET') {
      if (state.rejectOptional && (url.searchParams.get('fields') || '').includes('title_km')) {
        return jsonResponse(res, 400, { errors: [{ message: 'Unknown field title_km' }] });
      }
      const novelEq = url.searchParams.get('filter[novel][_eq]');
      const numberEq = url.searchParams.get('filter[number][_eq]');
      const statusEq = url.searchParams.get('filter[status][_eq]');
      let rows = [...state.chapters.values()];
      if (novelEq !== null) rows = rows.filter((row) => String(row.novel) === String(novelEq));
      if (numberEq !== null) rows = rows.filter((row) => String(row.number) === String(numberEq));
      if (statusEq !== null) rows = rows.filter((row) => row.status === statusEq);
      const sort = url.searchParams.get('sort') || 'id';
      rows.sort((a, b) => (sort === 'number' ? a.number - b.number : a.id - b.id));
      const limit = Number(url.searchParams.get('limit') || 250);
      const offset = Number(url.searchParams.get('offset') || 0);
      return jsonResponse(res, 200, { data: rows.slice(offset, offset + limit) });
    }
    if (url.pathname === '/items/sdab_chapters' && req.method === 'POST') {
      const body = JSON.parse(raw.toString('utf8'));
      if (state.rejectOptional && hasOptional(body)) {
        return jsonResponse(res, 400, { errors: [{ message: 'Unknown optional Khmer field' }] });
      }
      const stored = { id: state.nextId++, has_text: false, transcript: null, ...body };
      state.chapters.set(stored.id, stored);
      return jsonResponse(res, 200, { data: stored });
    }
    const chapterMatch = /^\/items\/sdab_chapters\/([^/]+)$/.exec(url.pathname);
    if (chapterMatch && req.method === 'GET') {
      const id = Number(decodeURIComponent(chapterMatch[1]));
      const chapter = state.chapters.get(id);
      if (!chapter) return jsonResponse(res, 404, { errors: [{ message: 'Not found' }] });
      return jsonResponse(res, 200, { data: chapter });
    }
    if (chapterMatch && req.method === 'PATCH') {
      const id = Number(decodeURIComponent(chapterMatch[1]));
      const existing = state.chapters.get(id);
      if (!existing) return jsonResponse(res, 404, { errors: [{ message: 'Not found' }] });
      const body = JSON.parse(raw.toString('utf8'));
      if (state.rejectOptional && hasOptional(body)) {
        return jsonResponse(res, 400, { errors: [{ message: 'Unknown optional Khmer field' }] });
      }
      const updated = { ...existing, ...body, id };
      state.chapters.set(id, updated);
      return jsonResponse(res, 200, { data: updated });
    }

    return jsonResponse(res, 404, { errors: [{ message: 'Not found: ' + req.method + ' ' + url.pathname }] });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  return { server, url, state, close: () => new Promise((resolve) => server.close(resolve)) };
}

test('ingest auth + local mode publishes contiguous chapters and serves media, text and covers', async (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'sdab-ingest-'));
  const mediaDir = join(temp, 'media');
  const app = await listen({
    dbPath: ':memory:',
    mediaDir,
    cmsOptions: { url: '', token: '' },
    paymentOptions: { secretKey: '', webhookSecret: '' },
    ingestOptions: {
      token: 'ingest-secret',
      directusUrl: '',
      directusToken: '',
      directusEmail: '',
      directusPassword: '',
    },
  });
  t.after(async () => {
    if (app.server.listening) await app.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const auth = { Authorization: 'Bearer ingest-secret' };

  assert.equal((await fetch(app.origin + '/api/ingest/status')).status, 401);
  assert.equal((await fetch(app.origin + '/api/ingest/status', { headers: { Authorization: 'Bearer wrong' } })).status, 401);
  const status = await fetch(app.origin + '/api/ingest/status', { headers: auth });
  assert.equal(status.status, 200);
  const statusBody = await status.json();
  assert.equal(statusBody.mode, 'local');
  assert.equal(statusBody.directusWritable, false);
  assert.equal(JSON.stringify(statusBody).includes('ingest-secret'), false);

  const putNovel = (body, slug = 'khmer-test') =>
    fetch(`${app.origin}/api/ingest/novels/${slug}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const created = await putNovel({
    title: 'Khmer Test Novel',
    author: 'Sastra Author',
    description: 'A test novel from Sastra.',
    tags: ['Fantasy', 'Khmer'],
    color: '#112233',
    status: 'draft',
    titleKm: 'ប្រលោមលោកសាកល្បង',
    descriptionKm: 'ការពិពណ៌នាសាកល្បង',
    coverBase64: PNG.toString('base64'),
    coverMime: 'image/png',
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.mode, 'local');
  assert.equal(createdBody.novel.slug, 'khmer-test');
  assert.equal(createdBody.novel.hasCover, true);
  assert.equal(createdBody.action, 'created');

  assert.equal((await putNovel({ title: 'Reserved', author: 'X' }, 'lantern-at-dawn')).status, 400);
  assert.equal((await putNovel({ title: 'Bad cover', author: 'X', coverBase64: PNG.toString('base64'), coverMime: 'image/jpeg' })).status, 400);
  assert.equal((await putNovel({ title: 'Bad slug', author: 'X' }, 'Bad_Slug')).status, 400);

  // Draft novel is not in the public catalog yet.
  let catalog = await (await fetch(app.origin + '/api/catalog')).json();
  assert.equal(catalog.books.some((book) => book.slug === 'khmer-test'), false);
  assert.equal((await fetch(app.origin + '/api/covers/khmer-test')).status, 404);

  async function uploadChapter(number, { title, price = 0, status = 'published', transcript, seconds = 1.5, wavBuffer } = {}) {
    const form = new FormData();
    form.set('number', String(number));
    form.set('title', title || `Chapter ${number}`);
    form.set('price', String(price));
    form.set('status', status);
    if (transcript !== undefined) form.set('transcript', transcript);
    form.set('audio', new Blob([wavBuffer || makeWav(seconds)], { type: 'audio/wav' }), `chapter-${number}.wav`);
    return fetch(`${app.origin}/api/ingest/novels/khmer-test/chapters`, {
      method: 'POST',
      headers: auth,
      body: form,
    });
  }

  const chapter1Buffer = makeWav(1.5);
  const ch1 = await uploadChapter(1, { title: 'The Beginning', transcript: 'ជំពូកទីមួយ។ សួស្តី!', wavBuffer: chapter1Buffer });
  assert.equal(ch1.status, 201);
  const ch1Body = await ch1.json();
  assert.equal(ch1Body.chapter.number, 1);
  assert.equal(ch1Body.chapter.duration, 1.5);
  assert.equal(ch1Body.chapter.price, 0);
  assert.equal(ch1Body.chapter.hasText, true);
  assert.equal(ch1Body.action, 'created');

  const ch1Again = await uploadChapter(1, { title: 'The Beginning', transcript: 'ជំពូកទីមួយ។ សួស្តី!', wavBuffer: chapter1Buffer });
  assert.equal(ch1Again.status, 200);
  assert.equal((await ch1Again.json()).action, 'unchanged');

  const ch3 = await uploadChapter(3, { title: 'Chapter 3', price: 25, seconds: 2 });
  assert.equal(ch3.status, 201);

  const badWav = await uploadChapter(2, { title: 'Broken', wavBuffer: Buffer.from('not a wav file at all') });
  assert.equal(badWav.status, 400);
  const hugeTranscript = await uploadChapter(2, { title: 'Huge text', transcript: 'x'.repeat(1024 * 1024 + 1) });
  assert.equal(hugeTranscript.status, 413);

  const publish1 = await fetch(`${app.origin}/api/ingest/novels/khmer-test/publish`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'published' }),
  });
  assert.equal(publish1.status, 200);
  const publish1Body = await publish1.json();
  assert.deepEqual(publish1Body.publishedChapters, [1]);

  catalog = await (await fetch(app.origin + '/api/catalog')).json();
  let book = catalog.books.find((item) => item.slug === 'khmer-test');
  assert.ok(book);
  assert.equal(book.t, 'Khmer Test Novel');
  assert.equal(book.a, 'Sastra Author');
  assert.equal(book.titleKm, 'ប្រលោមលោកសាកល្បង');
  assert.equal(book.descriptionKm, 'ការពិពណ៌នាសាកល្បង');
  assert.equal(book.coverUrl, '/api/covers/khmer-test');
  assert.equal(book.chapters.length, 1);
  assert.equal(book.chapters[0].no, 1);
  assert.equal(book.chapters[0].duration, 1.5);
  assert.equal(book.chapters[0].paid, false);

  const cover = await fetch(app.origin + '/api/covers/khmer-test');
  assert.equal(cover.status, 200);
  assert.equal(cover.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await cover.arrayBuffer()), PNG);

  const media = await fetch(app.origin + '/api/media/khmer-test/1', { headers: { Range: 'bytes=0-99' } });
  assert.equal(media.status, 206);
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), chapter1Buffer.subarray(0, 100));
  assert.equal((await fetch(app.origin + '/api/media/khmer-test/3')).status, 404);

  const text = await fetch(app.origin + '/api/text/khmer-test/1');
  assert.equal(text.status, 200);
  assert.equal((await text.json()).text, 'ជំពូកទីមួយ។ សួស្តី!');

  const ch2 = await uploadChapter(2, { title: 'Chapter 2', price: 10, seconds: 2, transcript: 'ជំពូកទីពីរ។' });
  assert.equal(ch2.status, 201);
  const publish2 = await fetch(`${app.origin}/api/ingest/novels/khmer-test/publish`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(publish2.status, 200);
  assert.deepEqual((await publish2.json()).publishedChapters, [1, 2, 3]);

  catalog = await (await fetch(app.origin + '/api/catalog')).json();
  book = catalog.books.find((item) => item.slug === 'khmer-test');
  assert.equal(book.chapters.length, 3);
  assert.equal(book.chapters[1].paid, true);
  assert.equal(book.chapters[2].paid, true);
  assert.equal((await fetch(app.origin + '/api/media/khmer-test/2')).status, 401);

  const detail = await fetch(app.origin + '/api/ingest/novels/khmer-test', { headers: auth });
  assert.equal(detail.status, 200);
  const detailBody = await detail.json();
  assert.equal(detailBody.novel.status, 'published');
  assert.deepEqual(detailBody.novel.chapters.map((chapter) => chapter.number), [1, 2, 3]);

  // Updating chapter text refreshes the served transcript without restarting.
  const updated = await uploadChapter(1, { title: 'The Beginning', transcript: 'អត្ថបទថ្មី។', wavBuffer: makeWav(1.25) });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).action, 'updated');
  assert.equal((await (await fetch(app.origin + '/api/text/khmer-test/1')).json()).text, 'អត្ថបទថ្មី។');
  catalog = await (await fetch(app.origin + '/api/catalog')).json();
  assert.equal(catalog.books.find((item) => item.slug === 'khmer-test').chapters[0].duration, 1.25);
});

test('ingest status returns 503 when INGEST_API_TOKEN is not configured', async (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'sdab-ingest-off-'));
  const app = await listen({
    dbPath: ':memory:',
    mediaDir: join(temp, 'media'),
    cmsOptions: { url: '', token: '' },
    paymentOptions: { secretKey: '', webhookSecret: '' },
    ingestOptions: {
      token: '',
      directusUrl: '',
      directusToken: '',
      directusEmail: '',
      directusPassword: '',
    },
  });
  t.after(async () => {
    if (app.server.listening) await app.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const res = await fetch(app.origin + '/api/ingest/status', { headers: { Authorization: 'Bearer anything' } });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /not configured/);
});

test('ingest Directus mode logs in, retries optional Khmer fields, upserts chapters, publishes prefix and invalidates CMS cache', async (t) => {
  const mock = await startMockDirectus();
  const temp = mkdtempSync(join(tmpdir(), 'sdab-ingest-cms-'));
  const app = await listen({
    dbPath: ':memory:',
    mediaDir: join(temp, 'media'),
    cmsOptions: { url: mock.url, token: 'cms-read-token', ttl: 60000 },
    paymentOptions: { secretKey: '', webhookSecret: '' },
    ingestOptions: {
      token: 'ingest-secret',
      directusUrl: mock.url,
      directusToken: '',
      directusEmail: 'admin@example.test',
      directusPassword: 'admin-password-123',
    },
  });
  t.after(async () => {
    if (app.server.listening) await app.close();
    await mock.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const auth = { Authorization: 'Bearer ingest-secret' };

  // Prime the CMS cache before writing anything.
  const initialCatalog = await (await fetch(app.origin + '/api/catalog')).json();
  assert.equal(initialCatalog.books.some((book) => book.slug === 'directus-slug'), false);
  const cmsFetchesBefore = mock.state.requests.filter((item) => item.auth === 'Bearer cms-read-token').length;
  assert.ok(cmsFetchesBefore > 0);

  const novelRes = await fetch(app.origin + '/api/ingest/novels/directus-slug', {
    method: 'PUT',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Directus Novel',
      author: 'Directus Author',
      description: 'Stored in Directus.',
      tags: ['Adventure'],
      color: '#224466',
      status: 'draft',
      titleKm: 'ចំណងជើងខ្មែរ',
      descriptionKm: 'ការពិពណ៌នាខ្មែរ',
      coverBase64: PNG.toString('base64'),
      coverMime: 'image/png',
    }),
  });
  assert.equal(novelRes.status, 201);
  const novelBody = await novelRes.json();
  assert.equal(novelBody.mode, 'directus');
  assert.equal(novelBody.novel.hasCover, true);
  assert.equal(mock.state.loginCalls, 1);
  const storedNovel = [...mock.state.novels.values()].find((item) => item.slug === 'directus-slug');
  const currentNovel = () => mock.state.novels.get(storedNovel.id);
  assert.ok(storedNovel);
  assert.equal(storedNovel.title, 'Directus Novel');
  assert.equal(storedNovel.status, 'draft');
  assert.equal(storedNovel.title_km, undefined, 'optional field retried without breaking write');
  assert.match(storedNovel.cover, /^[a-f0-9-]{36}$/);

  async function uploadChapter(number, { title, price = 0, status = 'draft', transcript, seconds = 1.5, wavBuffer } = {}) {
    const form = new FormData();
    form.set('number', String(number));
    form.set('title', title || `Chapter ${number}`);
    form.set('price', String(price));
    form.set('status', status);
    if (transcript !== undefined) form.set('transcript', transcript);
    form.set('titleKm', `ជំពូកទី${number}`);
    form.set('audio', new Blob([wavBuffer || makeWav(seconds)], { type: 'audio/wav' }), `chapter-${number}.wav`);
    return fetch(`${app.origin}/api/ingest/novels/directus-slug/chapters`, {
      method: 'POST',
      headers: auth,
      body: form,
    });
  }

  const ch1Wav = makeWav(1.5);
  const ch1 = await uploadChapter(1, { title: 'Chapter One', transcript: 'ជំពូកទីមួយ។', wavBuffer: ch1Wav });
  assert.equal(ch1.status, 201);
  const ch1Body = await ch1.json();
  assert.equal(ch1Body.chapter.duration, 1.5);
  assert.equal(ch1Body.chapter.status, 'draft');
  assert.equal(ch1Body.action, 'created');

  const ch2 = await uploadChapter(2, { title: 'Chapter Two', price: 10, seconds: 2, transcript: 'ជំពូកទីពីរ។' });
  assert.equal(ch2.status, 201);
  const ch4 = await uploadChapter(4, { title: 'Chapter Four', seconds: 1, transcript: 'ជំពូកទីបួន។' });
  assert.equal(ch4.status, 201);

  const chaptersForNovel = () =>
    [...mock.state.chapters.values()].filter((item) => item.novel === storedNovel.id).sort((a, b) => a.number - b.number);
  assert.deepEqual(chaptersForNovel().map((item) => item.number), [1, 2, 4]);
  assert.equal(chaptersForNovel()[0].title, 'Chapter One');
  assert.equal(chaptersForNovel()[0].transcript, 'ជំពូកទីមួយ។');
  assert.equal(chaptersForNovel()[0].title_km, undefined, 'chapter optional field retry succeeded');

  const publish = await fetch(`${app.origin}/api/ingest/novels/directus-slug/publish`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'published' }),
  });
  assert.equal(publish.status, 200);
  const publishBody = await publish.json();
  assert.equal(publishBody.mode, 'directus');
  assert.deepEqual(publishBody.publishedChapters, [1, 2]);
  assert.equal(currentNovel().status, 'published');
  assert.deepEqual(
    chaptersForNovel().map((item) => [item.number, item.status]),
    [
      [1, 'published'],
      [2, 'published'],
      [4, 'draft'],
    ]
  );

  // Catalog must reflect the write immediately, even though CMS TTL is 60s.
  const catalog = await (await fetch(app.origin + '/api/catalog')).json();
  const book = catalog.books.find((item) => item.slug === 'directus-slug');
  assert.ok(book);
  assert.equal(book.t, 'Directus Novel');
  assert.equal(book.a, 'Directus Author');
  assert.equal(book.description, 'Stored in Directus.');
  assert.equal(book.coverUrl, '/api/covers/directus-slug');
  assert.deepEqual(book.chapters.map((item) => item.no), [1, 2]);
  assert.equal(book.chapters[0].duration, 1.5);
  assert.equal(book.chapters[0].paid, false);
  assert.equal(book.chapters[1].paid, true);

  const cover = await fetch(app.origin + '/api/covers/directus-slug');
  assert.equal(cover.status, 200);
  assert.equal(cover.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await cover.arrayBuffer()), PNG);

  const media = await fetch(app.origin + '/api/media/directus-slug/1');
  assert.equal(media.status, 200);
  assert.match(media.headers.get('content-type'), /audio\/wav/);
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), ch1Wav);

  const transcript = await fetch(app.origin + '/api/text/directus-slug/1');
  assert.equal(transcript.status, 200);
  assert.equal((await transcript.json()).text, 'ជំពូកទីមួយ។');
  assert.equal((await fetch(app.origin + '/api/media/directus-slug/4')).status, 404);
  assert.equal((await fetch(app.origin + '/api/media/directus-slug/2')).status, 401);

  // Re-uploading an existing chapter updates it in place instead of duplicating rows.
  const oldAudioId = chaptersForNovel()[0].audio;
  const ch1Update = await uploadChapter(1, {
    title: 'Chapter One Revised',
    transcript: 'អត្ថបទកែសម្រួល។',
    seconds: 1.25,
    status: 'published',
  });
  assert.equal(ch1Update.status, 200);
  assert.equal((await ch1Update.json()).action, 'updated');
  assert.equal(chaptersForNovel().length, 3);
  assert.equal(chaptersForNovel()[0].title, 'Chapter One Revised');
  assert.equal(chaptersForNovel()[0].duration, 1.25);
  assert.notEqual(chaptersForNovel()[0].audio, oldAudioId);
  assert.ok(mock.state.deletedFiles.includes(oldAudioId), 'old audio file cleaned up');
  const updatedMedia = await fetch(app.origin + '/api/media/directus-slug/1');
  assert.equal(updatedMedia.status, 200);
  assert.match(updatedMedia.headers.get('content-length'), /^\d+$/);

  // Fill the gap at chapter 3; publish now releases 1..4.
  const ch3 = await uploadChapter(3, { title: 'Chapter Three', seconds: 1, transcript: 'ជំពូកទីបី។' });
  assert.equal(ch3.status, 201);
  const publishAll = await fetch(`${app.origin}/api/ingest/novels/directus-slug/publish`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(publishAll.status, 200);
  assert.deepEqual((await publishAll.json()).publishedChapters, [1, 2, 3, 4]);

  const detail = await fetch(app.origin + '/api/ingest/novels/directus-slug', { headers: auth });
  assert.equal(detail.status, 200);
  const detailBody = await detail.json();
  assert.equal(detailBody.novel.status, 'published');
  assert.deepEqual(detailBody.novel.chapters.map((item) => item.number), [1, 2, 3, 4]);

  const sessionRequests = mock.state.requests.filter((item) => item.auth === 'Bearer session-token');
  assert.ok(sessionRequests.length > 0, 'ingest used the logged-in Directus session token');
  assert.equal(mock.state.loginCalls, 1, 'Directus login token is cached across requests');
});

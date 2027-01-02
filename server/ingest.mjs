import { createHash, timingSafeEqual } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const STATUSES = new Set(['draft', 'published', 'archived']);
const COLOR = /^#[a-f0-9]{6}$/i;
const RESERVED_SLUG = 'lantern-at-dawn';
const MAX_TRANSCRIPT_BYTES = 1024 * 1024;
const COVER_MAX_BYTES = 8 * 1024 * 1024;
const JSON_BODY_LIMIT = 12 * 1024 * 1024;
const DIRECTUS_PAGE = 250;

const AUDIO_MIME_EXT = {
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/ogg': '.ogg',
  'application/ogg': '.ogg',
};
const COVER_MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

const fail = (status, message) => Object.assign(new Error(message), { status });
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const sha256Buffer = (value) => createHash('sha256').update(value).digest();
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function parseEnvInt(name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(raw)) throw Error(`${name} must be a non-negative integer`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw Error(`${name} must be between ${min} and ${max}`);
  }
  return value;
}

function normalizeMime(value) {
  return typeof value === 'string' ? value.split(';')[0].trim().toLowerCase() : '';
}

/** Compute duration in seconds from a PCM WAV container. Returns null for non-WAV or invalid headers. */
export function wavDuration(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null;
  let offset = 12;
  let format = null;
  let dataBytes = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > buffer.length) return null;
    if (id === 'fmt ' && size >= 16) format = buffer.subarray(start, end);
    else if (id === 'data') dataBytes += size;
    offset = end + (size % 2);
  }
  if (!format || dataBytes <= 0) return null;
  const byteRate = format.readUInt32LE(8);
  if (!Number.isFinite(byteRate) || byteRate <= 0) return null;
  const duration = dataBytes / byteRate;
  return Number.isFinite(duration) && duration > 0 && duration <= 86400 ? duration : null;
}

function sniffCoverMime(buffer) {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) return 'image/png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buffer.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return '';
}

function readRawBody(req, limit) {
  return new Promise((resolveBody, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      reject(fail(413, 'Request too large'));
      return;
    }
    let size = 0;
    let exceeded = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        exceeded = true;
        chunks.length = 0;
        return;
      }
      if (!exceeded) chunks.push(chunk);
    });
    req.on('end', () => (exceeded ? reject(fail(413, 'Request too large')) : resolveBody(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

async function readPayload(req, { jsonLimit = JSON_BODY_LIMIT, multipartLimit }) {
  const contentType = req.headers['content-type'] || '';
  const type = contentType.split(';')[0].trim().toLowerCase();
  if (type === 'application/json') {
    const raw = await readRawBody(req, jsonLimit);
    let data;
    try {
      data = JSON.parse(raw.toString('utf8'));
    } catch {
      throw fail(400, 'Invalid JSON object');
    }
    if (!plain(data)) throw fail(400, 'Invalid JSON object');
    return { kind: 'json', data, files: {} };
  }
  if (type === 'multipart/form-data') {
    const raw = await readRawBody(req, multipartLimit);
    let form;
    try {
      const parsed = new Request('http://ingest.invalid/upload', {
        method: 'POST',
        headers: { 'content-type': contentType },
        body: raw,
      });
      form = await parsed.formData();
    } catch {
      throw fail(400, 'Invalid multipart form data');
    }
    const data = {};
    const files = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') {
        data[key] = value;
      } else if (value && typeof value.arrayBuffer === 'function') {
        const buffer = Buffer.from(await value.arrayBuffer());
        files[key] = {
          data: buffer,
          filename: typeof value.name === 'string' && value.name ? value.name : key,
          type: normalizeMime(value.type),
        };
      }
    }
    return { kind: 'multipart', data, files };
  }
  throw fail(415, 'Use application/json or multipart/form-data');
}

function optionalString(data, keys, max) {
  for (const key of keys) {
    if (data[key] === undefined || data[key] === null) continue;
    if (typeof data[key] !== 'string') throw fail(400, 'Invalid field value');
    const value = data[key].trim();
    if (!value) return '';
    if (value.length > max) throw fail(400, 'Field too long');
    return value;
  }
  return undefined;
}

function requiredString(data, key, max) {
  const raw = data[key];
  if (typeof raw !== 'string' || !raw.trim()) throw fail(400, `Missing ${key}`);
  const value = raw.trim();
  if (value.length > max) throw fail(400, `${key} is too long`);
  return value;
}

function parseTags(value, label = 'tags') {
  if (value === undefined || value === null || value === '') return undefined;
  let list = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      list = JSON.parse(trimmed);
    } catch {
      list = trimmed.split(',').map((item) => item.trim());
    }
  }
  if (!Array.isArray(list) || list.length > 12) throw fail(400, `Invalid ${label}`);
  const cleaned = [];
  for (const item of list) {
    if (typeof item !== 'string') throw fail(400, `Invalid ${label}`);
    const tag = item.trim();
    if (!tag) continue;
    if (tag.length > 60) throw fail(400, `${label} entry is too long`);
    cleaned.push(tag);
  }
  return cleaned.slice(0, 12);
}

function parseSlug(value) {
  if (typeof value !== 'string') throw fail(400, 'Invalid novel slug');
  const slug = value.trim().toLowerCase();
  if (slug.length < 1 || slug.length > 140 || !SLUG.test(slug) || slug === RESERVED_SLUG) {
    throw fail(400, 'Invalid novel slug');
  }
  return slug;
}

function parseNovelInput(payload, defaultStatus) {
  const { data, files } = payload;
  const title = requiredString(data, 'title', 200);
  const author = requiredString(data, 'author', 200);
  const description = optionalString(data, ['description'], 10000);
  const tags = parseTags(data.tags);
  const rawColor = optionalString(data, ['color'], 7);
  if (rawColor !== undefined && rawColor !== '' && !COLOR.test(rawColor)) throw fail(400, 'Invalid color');
  const color = rawColor || undefined;
  let status;
  if (data.status !== undefined && data.status !== null && data.status !== '') {
    if (typeof data.status !== 'string' || !STATUSES.has(data.status.trim())) throw fail(400, 'Invalid status');
    status = data.status.trim();
  }
  const titleKm = optionalString(data, ['titleKm', 'title_km'], 200);
  const descriptionKm = optionalString(data, ['descriptionKm', 'description_km'], 10000);
  const synopsisKm = optionalString(data, ['synopsisKm', 'synopsis_km'], 10000);
  const tagsKm = parseTags(data.tagsKm ?? data.tags_km, 'tagsKm');

  let cover = null;
  if (files.cover) {
    cover = { data: files.cover.data, mime: files.cover.type };
  } else if (typeof data.coverBase64 === 'string' && data.coverBase64.trim()) {
    let base64 = data.coverBase64.trim();
    let mime = normalizeMime(data.coverMime ?? data.coverType ?? data.mime);
    const dataUrl = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(base64);
    if (dataUrl) {
      mime = normalizeMime(dataUrl[1]);
      base64 = dataUrl[2];
    }
    if (!base64 || base64.length > Math.ceil((COVER_MAX_BYTES * 4) / 3) + 16) {
      throw fail(413, 'Cover image is too large');
    }
    let buffer;
    try {
      buffer = Buffer.from(base64, 'base64');
    } catch {
      throw fail(400, 'Invalid cover image');
    }
    cover = { data: buffer, mime };
  }
  if (cover) {
    const sniffed = sniffCoverMime(cover.data);
    if (!sniffed) throw fail(400, 'Cover must be a JPEG, PNG, WebP, or AVIF image');
    const mime = COVER_MIME_EXT[cover.mime] ? cover.mime : sniffed;
    if (!COVER_MIME_EXT[mime] || sniffed !== mime) throw fail(400, 'Cover image type does not match its contents');
    if (cover.data.length > COVER_MAX_BYTES) throw fail(413, 'Cover image is too large');
    cover.mime = mime;
    cover.sha256 = sha256(cover.data);
  }

  return {
    title,
    author,
    ...(description !== undefined ? { description } : {}),
    ...(tags !== undefined ? { tags } : {}),
    ...(color !== undefined ? { color } : {}),
    status,
    ...(titleKm !== undefined ? { titleKm } : {}),
    ...(descriptionKm !== undefined ? { descriptionKm } : {}),
    ...(synopsisKm !== undefined ? { synopsisKm } : {}),
    ...(tagsKm !== undefined ? { tagsKm } : {}),
    cover,
  };
}

function parseChapterInput(payload, { defaultStatus, defaultPrice, maxAudioBytes }) {
  const { data, files } = payload;
  let number;
  if (typeof data.number === 'number') number = data.number;
  else if (typeof data.number === 'string' && /^\d+$/.test(data.number.trim())) number = Number(data.number.trim());
  else throw fail(400, 'Invalid chapter number');
  if (!Number.isInteger(number) || number < 1 || number > 10000) throw fail(400, 'Invalid chapter number');

  const title = requiredString(data, 'title', 200);

  let price = defaultPrice;
  if (data.price !== undefined && data.price !== null && data.price !== '') {
    const raw = typeof data.price === 'number' ? data.price : Number(String(data.price).trim());
    if (!Number.isInteger(raw) || raw < 0 || raw > 100000000) throw fail(400, 'Invalid chapter price');
    price = raw;
  }

  let status = defaultStatus;
  if (data.status !== undefined && data.status !== null && data.status !== '') {
    if (typeof data.status !== 'string' || !STATUSES.has(data.status.trim())) throw fail(400, 'Invalid status');
    status = data.status.trim();
  }

  let audioBuffer = null;
  let audioMime = '';
  if (files.audio) {
    audioBuffer = files.audio.data;
    audioMime = files.audio.type;
    if (!AUDIO_MIME_EXT[audioMime]) {
      const inferred = extname(files.audio.filename).toLowerCase();
      const match = Object.entries(AUDIO_MIME_EXT).find(([, extension]) => extension === inferred);
      if (match) audioMime = match[0];
    }
  } else if (typeof data.audioBase64 === 'string' && data.audioBase64.trim()) {
    if (data.audioBase64.length > Math.ceil((maxAudioBytes * 4) / 3) + 16) {
      throw fail(413, 'Audio file is too large');
    }
    try {
      audioBuffer = Buffer.from(data.audioBase64.trim(), 'base64');
    } catch {
      throw fail(400, 'Invalid audio upload');
    }
    audioMime = normalizeMime(data.audioMime ?? data.audioType ?? data.mime);
  }
  if (!audioBuffer || audioBuffer.length === 0) throw fail(400, 'Chapter audio is required');
  if (audioBuffer.length > maxAudioBytes) throw fail(413, 'Audio file is too large');
  if (!AUDIO_MIME_EXT[audioMime]) throw fail(400, 'Unsupported audio type');
  const extension = AUDIO_MIME_EXT[audioMime];
  if (extension === '.wav') {
    if (audioBuffer.toString('ascii', 0, 4) !== 'RIFF') throw fail(400, 'Invalid WAV audio');
  }

  let duration = null;
  if (extension === '.wav') {
    const parsed = wavDuration(audioBuffer);
    if (parsed === null) throw fail(400, 'Invalid WAV audio');
    duration = parsed;
  } else if (data.duration !== undefined && data.duration !== null && data.duration !== '') {
    const raw = typeof data.duration === 'number' ? data.duration : Number(String(data.duration).trim());
    if (!Number.isFinite(raw) || raw <= 0 || raw > 86400) throw fail(400, 'Invalid chapter duration');
    duration = raw;
  } else {
    throw fail(400, 'duration is required for non-WAV audio');
  }
  duration = Math.round(duration * 1000) / 1000;
  if (!(duration > 0 && duration <= 86400)) throw fail(400, 'Invalid chapter duration');

  let transcript = null;
  if (data.transcript !== undefined && data.transcript !== null) {
    if (typeof data.transcript !== 'string') throw fail(400, 'Invalid transcript');
    // Multipart form encoding turns newlines into CRLF; keep stored transcripts LF.
    const trimmed = data.transcript.replace(/\r\n?/g, '\n').trim();
    if (trimmed) {
      if (Buffer.byteLength(trimmed, 'utf8') > MAX_TRANSCRIPT_BYTES) throw fail(413, 'Transcript is too large');
      transcript = trimmed;
    }
  }
  const titleKm = optionalString(data, ['titleKm', 'title_km'], 200);

  return {
    number,
    title,
    price,
    status,
    duration,
    audio: { data: audioBuffer, mime: audioMime, extension, sha256: sha256(audioBuffer) },
    transcript,
    ...(titleKm !== undefined ? { titleKm } : {}),
  };
}

function atomicWrite(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, text, { encoding: 'utf8', mode: 0o600 });
  renameSync(temp, path);
}

function removeIfExists(path) {
  if (!path) return;
  try {
    rmSync(path, { force: true });
  } catch {
    // Cleanup of replaced media is best effort.
  }
}

function isLoopbackHost(hostname) {
  const host = hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

function validateDirectusUrl(url) {
  let base;
  try {
    base = new URL(url);
  } catch {
    throw Error('Invalid DIRECTUS_INGEST_URL');
  }
  if (base.username || base.password || base.search || base.hash) throw Error('Invalid DIRECTUS_INGEST_URL');
  if (base.protocol === 'https:') return base;
  if (base.protocol === 'http:' && (isLoopbackHost(base.hostname) || base.hostname.toLowerCase() === 'directus')) {
    return base;
  }
  throw Error('DIRECTUS_INGEST_URL must use HTTPS (HTTP is allowed only for localhost or the compose directus host)');
}

class DirectusError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.directus = true;
  }
}

function describeDirectusError(error, action = 'request') {
  if (!(error instanceof DirectusError)) return error?.message || `Content service ${action} failed`;
  const detail = error.message ? `: ${error.message.slice(0, 180)}` : '';
  if (error.status === 401 || error.status === 403) return `Content service rejected ingest credentials (${error.status})${detail}`;
  return `Content service ${action} failed (${error.status})${detail}`;
}

function createDirectusClient({ url, token, email, password, fetchImpl }) {
  const base = validateDirectusUrl(url);
  const endpoint = (path) => base.href.replace(/\/$/, '') + path;
  let accessToken = token || null;
  let tokenExpires = token ? Infinity : 0;

  async function login() {
    if (!email || !password) throw fail(503, 'Content service ingest credentials are not configured');
    let response;
    try {
      response = await fetchImpl(endpoint('/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, password }),
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw fail(502, 'Content service is unavailable');
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok || typeof payload?.data?.access_token !== 'string') {
      throw fail(502, `Content service login failed (${response.status})`);
    }
    accessToken = payload.data.access_token;
    const ttl = Number(payload.data.expires) || 900000;
    tokenExpires = Date.now() + Math.max(30000, ttl - 60000);
  }

  async function ensureToken(force = false) {
    if (!force && accessToken && Date.now() < tokenExpires) return accessToken;
    if (!token) await login();
    else if (!accessToken) accessToken = token;
    return accessToken;
  }

  async function send(path, { method = 'GET', data, form, signal, timeout = 30000 } = {}) {
    const headers = { Accept: 'application/json' };
    let body;
    if (form) body = form;
    else if (data !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(data);
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const bearer = await ensureToken(attempt > 0);
      let response;
      try {
        response = await fetchImpl(endpoint(path), {
          method,
          headers: { ...headers, Authorization: `Bearer ${bearer}` },
          body,
          redirect: 'error',
          signal: signal || AbortSignal.timeout(timeout),
        });
      } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
          throw fail(504, 'Content service timed out');
        }
        throw fail(502, 'Content service is unavailable');
      }
      const payload = await response.json().catch(() => null);
      if (response.status === 401 && !token && attempt === 0) {
        tokenExpires = 0;
        accessToken = null;
        continue;
      }
      if (!response.ok) {
        const message = payload?.errors?.[0]?.message || payload?.error || '';
        throw new DirectusError(response.status, String(message || 'Request rejected'));
      }
      return payload?.data;
    }
    throw new DirectusError(401, 'Authentication failed');
  }

  async function api(path, options, action = 'request') {
    try {
      return await send(path, options);
    } catch (error) {
      if (error instanceof DirectusError) throw fail(502, describeDirectusError(error, action));
      throw error;
    }
  }

  return { send, api, fetchImpl, endpoint };
}

function createLocalStore({ mediaDir, defaultStatus }) {
  const root = resolve(mediaDir, 'ingest');
  const manifestPath = resolve(root, 'manifest.json');
  let queue = Promise.resolve();

  function loadManifest() {
    if (!existsSync(manifestPath)) return { version: 1, novels: {} };
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch {
      throw fail(500, 'Local ingest manifest is unreadable');
    }
    if (!plain(parsed) || !plain(parsed.novels)) return { version: 1, novels: {} };
    return parsed;
  }

  function saveManifest(manifest) {
    atomicWrite(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  }

  function mutate(task) {
    const run = queue.catch(() => undefined).then(async () => {
      const manifest = loadManifest();
      const result = await task(manifest);
      saveManifest(manifest);
      return result;
    });
    queue = run.then(() => undefined, () => undefined);
    return run;
  }

  function fileAbs(relative) {
    if (typeof relative !== 'string' || !relative || relative.includes('\\') || relative.includes('\0')) return null;
    const target = resolve(root, relative);
    if (!target.startsWith(root + sep)) return null;
    return target;
  }

  function existsFile(relative) {
    const file = fileAbs(relative);
    if (!file || !existsSync(file)) return null;
    try {
      return statSync(file).isFile() ? file : null;
    } catch {
      return null;
    }
  }

  function localCatalog() {
    const catalog = new Map();
    const media = new Map();
    const covers = new Map();
    const manifest = loadManifest();
    for (const novel of Object.values(manifest.novels)) {
      if (!plain(novel) || novel.status !== 'published') continue;
      if (typeof novel.slug !== 'string' || !SLUG.test(novel.slug) || novel.slug.length > 140 || novel.slug === RESERVED_SLUG) continue;
      if (typeof novel.title !== 'string' || !novel.title.trim() || typeof novel.author !== 'string' || !novel.author.trim()) continue;
      const coverPath = novel.cover ? existsFile(novel.cover.file) : null;
      const book = {
        slug: novel.slug,
        t: novel.title.trim(),
        a: novel.author.trim(),
        description: typeof novel.description === 'string' ? novel.description : '',
        tags: Array.isArray(novel.tags) && novel.tags.length ? novel.tags.slice(0, 12) : ['Fiction'],
        c: COLOR.test(novel.color || '') ? novel.color : '#685443',
        chapters: [],
        coverUrl: coverPath ? '/api/covers/' + novel.slug : null,
      };
      if (novel.titleKm) book.titleKm = novel.titleKm;
      if (novel.descriptionKm) book.descriptionKm = novel.descriptionKm;
      if (novel.synopsisKm) book.synopsisKm = novel.synopsisKm;
      if (Array.isArray(novel.tagsKm) && novel.tagsKm.length) book.tagsKm = novel.tagsKm.slice(0, 12);
      if (coverPath) covers.set(novel.slug, coverPath);

      const rows = Object.values(novel.chapters || {})
        .filter((chapter) => plain(chapter) && chapter.status === 'published' && Number.isInteger(chapter.number) && chapter.number >= 1 && chapter.number <= 10000)
        .sort((a, b) => a.number - b.number);
      const byNumber = new Map();
      for (const chapter of rows) if (!byNumber.has(chapter.number)) byNumber.set(chapter.number, chapter);
      for (let number = 1; number <= 10000; number += 1) {
        const chapter = byNumber.get(number);
        if (!chapter) break;
        const audioFile = existsFile(chapter.audio?.file);
        if (!audioFile) break;
        const transcriptFile = chapter.transcript ? existsFile(chapter.transcript.file) : null;
        if (!(typeof chapter.title === 'string' && chapter.title.trim())) break;
        if (!(Number.isFinite(chapter.duration) && chapter.duration > 0 && chapter.duration <= 86400)) break;
        if (!(Number.isInteger(chapter.price) && chapter.price >= 0 && chapter.price <= 100000000)) break;
        const key = novel.slug + '/' + number;
        const item = { no: number, title: chapter.title.trim(), duration: Number(chapter.duration), paid: chapter.price > 0, audioUrl: '/api/media/' + key, hasText: Boolean(transcriptFile) };
        if (chapter.titleKm) item.titleKm = chapter.titleKm;
        book.chapters.push(item);
        media.set(key, { file: audioFile, transcript: transcriptFile });
      }
      catalog.set(novel.slug, book);
    }
    return { catalog, media, covers };
  }

  function safeRelative(relative) {
    const target = fileAbs(relative);
    return target && existsFile(relative) ? relative : null;
  }

  async function upsertNovel(slug, input) {
    return mutate((manifest) => {
      const existing = manifest.novels[slug];
      const status = input.status || existing?.status || defaultStatus;
      const tags = input.tags !== undefined ? input.tags : existing?.tags ?? [];
      const color = input.color || existing?.color || '#685443';
      const description = input.description !== undefined ? input.description : existing?.description ?? '';
      const novel = {
        slug,
        title: input.title,
        author: input.author,
        description,
        tags,
        color,
        status,
        ...(input.titleKm !== undefined ? { titleKm: input.titleKm } : existing?.titleKm ? { titleKm: existing.titleKm } : {}),
        ...(input.descriptionKm !== undefined ? { descriptionKm: input.descriptionKm } : existing?.descriptionKm ? { descriptionKm: existing.descriptionKm } : {}),
        ...(input.synopsisKm !== undefined ? { synopsisKm: input.synopsisKm } : existing?.synopsisKm ? { synopsisKm: existing.synopsisKm } : {}),
        ...(input.tagsKm !== undefined ? { tagsKm: input.tagsKm } : existing?.tagsKm ? { tagsKm: existing.tagsKm } : {}),
        cover: existing?.cover ?? null,
        chapters: existing?.chapters ?? {},
        updatedAt: new Date().toISOString(),
      };
      let replacedCover = null;
      if (input.cover) {
        const extension = COVER_MIME_EXT[input.cover.mime];
        const file = `covers/${slug}-${input.cover.sha256.slice(0, 12)}${extension}`;
        const abs = fileAbs(file);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, input.cover.data);
        if (existing?.cover?.file && existing.cover.file !== file) replacedCover = existing.cover.file;
        novel.cover = { file, mime: input.cover.mime, sha256: input.cover.sha256 };
      }
      manifest.novels[slug] = novel;
      if (replacedCover) removeIfExists(fileAbs(replacedCover));
      return {
        action: existing ? 'updated' : 'created',
        id: slug,
        slug,
        title: novel.title,
        author: novel.author,
        status: novel.status,
        hasCover: Boolean(novel.cover),
      };
    });
  }

  async function upsertChapter(slug, input) {
    return mutate((manifest) => {
      const novel = manifest.novels[slug];
      if (!novel) throw fail(404, 'Create the novel first');
      const existing = novel.chapters[String(input.number)];
      const sameAudio = existing?.audio?.sha256 === input.audio.sha256;
      const sameTranscript = (existing?.transcript?.sha256 || null) === (input.transcript ? sha256(input.transcript) : null);
      const sameMeta =
        existing &&
        existing.title === input.title &&
        existing.duration === input.duration &&
        existing.price === input.price &&
        existing.status === input.status &&
        (existing.titleKm || '') === (input.titleKm || '') &&
        existing.audio?.mime === input.audio.mime &&
        Boolean(existing.transcript) === Boolean(input.transcript);
      if (existing && sameAudio && sameTranscript && sameMeta) {
        const existingAudio = existsFile(existing.audio.file);
        const existingText = existing.transcript ? existsFile(existing.transcript.file) : true;
        if (existingAudio && existingText) {
          return {
            action: 'unchanged',
            id: `local-${slug}-${input.number}`,
            number: input.number,
            title: existing.title,
            duration: existing.duration,
            price: existing.price,
            status: existing.status,
            hasText: Boolean(existing.transcript),
            audio: existing.audio.file ? `local-${slug}-${existing.number}` : null,
          };
        }
      }
      const audioFile = `audio/${slug}-${input.number}-${input.audio.sha256.slice(0, 12)}${input.audio.extension}`;
      const audioAbs = fileAbs(audioFile);
      mkdirSync(dirname(audioAbs), { recursive: true });
      writeFileSync(audioAbs, input.audio.data);

      let transcript = null;
      if (input.transcript) {
        const textHash = sha256(input.transcript);
        const transcriptFile = `text/${slug}-${input.number}-${textHash.slice(0, 12)}.txt`;
        const transcriptAbs = fileAbs(transcriptFile);
        mkdirSync(dirname(transcriptAbs), { recursive: true });
        writeFileSync(transcriptAbs, input.transcript, 'utf8');
        transcript = { file: transcriptFile, sha256: textHash };
      }
      const replacedAudio = existing?.audio?.file && existing.audio.file !== audioFile ? existing.audio.file : null;
      const replacedText = existing?.transcript?.file && existing.transcript.file !== transcript?.file ? existing.transcript.file : null;
      const chapter = {
        number: input.number,
        title: input.title,
        duration: input.duration,
        price: input.price,
        status: input.status,
        ...(input.titleKm !== undefined ? { titleKm: input.titleKm } : existing?.titleKm ? { titleKm: existing.titleKm } : {}),
        audio: { file: audioFile, mime: input.audio.mime, sha256: input.audio.sha256, bytes: input.audio.data.length },
        transcript,
        updatedAt: new Date().toISOString(),
      };
      novel.chapters[String(input.number)] = chapter;
      if (replacedAudio) removeIfExists(fileAbs(replacedAudio));
      if (replacedText) removeIfExists(fileAbs(replacedText));
      return {
        action: existing ? 'updated' : 'created',
        id: `local-${slug}-${input.number}`,
        number: input.number,
        title: chapter.title,
        duration: chapter.duration,
        price: chapter.price,
        status: chapter.status,
        hasText: Boolean(chapter.transcript),
        audio: `local-${slug}-${input.number}`,
      };
    });
  }

  function publish(slug, status) {
    return mutate((manifest) => {
      const novel = manifest.novels[slug];
      if (!novel) throw fail(404, 'Novel not found');
      novel.status = status;
      const published = [];
      if (status === 'published') {
        for (let number = 1; number <= 10000; number += 1) {
          const chapter = novel.chapters[String(number)];
          const audio = chapter?.audio ? existsFile(chapter.audio.file) : null;
          if (!chapter || !audio) break;
          if (chapter.status !== 'published') {
            chapter.status = 'published';
            chapter.updatedAt = new Date().toISOString();
          }
          published.push(number);
        }
      }
      novel.updatedAt = new Date().toISOString();
      return { status: novel.status, publishedChapters: published };
    });
  }

  function getNovel(slug) {
    const novel = loadManifest().novels[slug];
    if (!novel) throw fail(404, 'Novel not found');
    const chapters = Object.values(novel.chapters || {})
      .filter((chapter) => plain(chapter) && Number.isInteger(chapter.number))
      .sort((a, b) => a.number - b.number)
      .map((chapter) => ({
        number: chapter.number,
        title: chapter.title,
        duration: chapter.duration,
        price: chapter.price,
        status: chapter.status,
        hasText: Boolean(chapter.transcript),
        audio: Boolean(chapter.audio?.file),
        ...(chapter.titleKm ? { titleKm: chapter.titleKm } : {}),
      }));
    return {
      id: novel.slug,
      slug: novel.slug,
      title: novel.title,
      author: novel.author,
      description: novel.description || '',
      tags: novel.tags || [],
      color: novel.color || '#685443',
      status: novel.status,
      hasCover: Boolean(novel.cover?.file && existsFile(novel.cover.file)),
      ...(novel.titleKm ? { titleKm: novel.titleKm } : {}),
      ...(novel.descriptionKm ? { descriptionKm: novel.descriptionKm } : {}),
      chapters,
    };
  }

  return { localCatalog, upsertNovel, upsertChapter, publish, getNovel, root, safeRelative };
}

export function createIngest(options = {}) {
  const token = options.token !== undefined ? String(options.token || '') : String(process.env.INGEST_API_TOKEN || '');
  const defaultStatusRaw = options.defaultStatus ?? process.env.INGEST_DEFAULT_STATUS ?? 'published';
  if (!STATUSES.has(defaultStatusRaw)) throw Error('INGEST_DEFAULT_STATUS must be draft, published, or archived');
  const defaultStatus = defaultStatusRaw;
  const defaultPrice = options.defaultPrice !== undefined
    ? options.defaultPrice
    : parseEnvInt('INGEST_DEFAULT_PRICE', 0, { min: 0, max: 100000000 });
  if (!Number.isInteger(defaultPrice) || defaultPrice < 0 || defaultPrice > 100000000) {
    throw Error('INGEST_DEFAULT_PRICE must be a non-negative integer');
  }
  const maxAudioBytes = options.maxAudioBytes !== undefined
    ? options.maxAudioBytes
    : parseEnvInt('INGEST_MAX_AUDIO_BYTES', 100 * 1024 * 1024, { min: 1024, max: 500 * 1024 * 1024 });
  if (!Number.isSafeInteger(maxAudioBytes) || maxAudioBytes < 1024 || maxAudioBytes > 500 * 1024 * 1024) {
    throw Error('INGEST_MAX_AUDIO_BYTES is out of range');
  }
  const mediaDir = options.mediaDir ?? process.env.MEDIA_DIR ?? resolve(process.cwd(), 'media');
  const fetchImpl = typeof options.fetch === 'function' ? options.fetch : (...args) => fetch(...args);
  const onChanged = typeof options.onChanged === 'function' ? options.onChanged : () => {};

  const directusToken = options.directusToken !== undefined
    ? String(options.directusToken || '')
    : String(process.env.DIRECTUS_INGEST_TOKEN || process.env.DIRECTUS_SETUP_TOKEN || '');
  const directusEmail = options.directusEmail !== undefined
    ? String(options.directusEmail || '')
    : String(process.env.DIRECTUS_ADMIN_EMAIL || '');
  const directusPassword = options.directusPassword !== undefined
    ? String(options.directusPassword || '')
    : String(process.env.DIRECTUS_ADMIN_PASSWORD || '');
  const hasDirectusCreds = Boolean(directusToken || (directusEmail && directusPassword));
  let directusUrl = '';
  if (Object.prototype.hasOwnProperty.call(options, 'directusUrl')) {
    directusUrl = String(options.directusUrl || '');
  } else if (process.env.DIRECTUS_INGEST_URL) {
    directusUrl = process.env.DIRECTUS_INGEST_URL;
  } else {
    const readUrl = process.env.DIRECTUS_URL || '';
    if (readUrl) {
      try {
        const parsed = new URL(readUrl);
        if (!isLoopbackHost(parsed.hostname)) directusUrl = readUrl;
      } catch {
        // Ignore malformed read URL; the read CMS layer validates it separately.
      }
    }
    if (!directusUrl && hasDirectusCreds) directusUrl = 'http://directus:8055';
  }
  const directusWritable = Boolean(directusUrl && hasDirectusCreds);
  const directus = directusWritable
    ? createDirectusClient({ url: directusUrl, token: directusToken, email: directusEmail, password: directusPassword, fetchImpl })
    : null;
  const local = createLocalStore({ mediaDir, defaultStatus });

  function authenticate(req) {
    if (!token) throw fail(503, 'Ingest API is not configured');
    const auth = req.headers.authorization;
    let provided = '';
    if (typeof auth === 'string' && /^Bearer\s+/i.test(auth)) provided = auth.replace(/^Bearer\s+/i, '').trim();
    else if (typeof req.headers['x-ingest-token'] === 'string') provided = req.headers['x-ingest-token'].trim();
    if (!provided || !timingSafeEqual(sha256Buffer(provided), sha256Buffer(token))) {
      throw fail(401, 'Invalid ingest token');
    }
  }

  async function uploadDirectusFile(buffer, mime, filename, title) {
    const form = new FormData();
    form.set('title', title);
    form.set('file', new Blob([buffer], { type: mime }), filename);
    return directus.api('/files', { method: 'POST', form, timeout: 300000 }, 'file upload');
  }

  async function deleteDirectusFile(id) {
    if (!id || !UUID.test(String(id))) return;
    try {
      await directus.send(`/files/${encodeURIComponent(id)}`, { method: 'DELETE', timeout: 30000 });
    } catch {
      // Deleting a replaced asset is best effort; the new record is already saved.
    }
  }

  async function directusFindNovel(slug) {
    const query = new URLSearchParams({
      'filter[slug][_eq]': slug,
      fields: 'id,slug,title,author,description,tags,color,cover,status',
      limit: '2',
    });
    const rows = await directus.api('/items/sdab_novels?' + query, {}, 'lookup');
    if (!Array.isArray(rows)) throw fail(502, 'Invalid content service response');
    if (rows.length > 1) throw fail(409, 'Multiple novels use that slug');
    return rows[0] || null;
  }

  async function directusListNovelChapters(novelId) {
    const rows = [];
    for (let offset = 0; offset <= 10000; offset += DIRECTUS_PAGE) {
      const query = new URLSearchParams({
        'filter[novel][_eq]': String(novelId),
        fields: 'id,novel,number,title,duration,price,audio,has_text,status',
        sort: 'number',
        limit: String(DIRECTUS_PAGE),
        offset: String(offset),
      });
      const page = await directus.api('/items/sdab_chapters?' + query, {}, 'lookup');
      if (!Array.isArray(page)) throw fail(502, 'Invalid content service response');
      rows.push(...page);
      if (page.length < DIRECTUS_PAGE) break;
    }
    return rows.sort((a, b) => Number(a.number) - Number(b.number));
  }

  async function directusWriteItem(path, method, body, optionalKeys) {
    const hasOptional = optionalKeys.some((key) => body[key] !== undefined);
    try {
      return await directus.send(path, { method, data: body, timeout: 60000 });
    } catch (error) {
      if (error instanceof DirectusError && hasOptional && [400, 403, 422].includes(error.status)) {
        const core = { ...body };
        for (const key of optionalKeys) delete core[key];
        try {
          return await directus.send(path, { method, data: core, timeout: 60000 });
        } catch (retryError) {
          if (retryError instanceof DirectusError) throw fail(502, describeDirectusError(retryError, 'write'));
          throw retryError;
        }
      }
      if (error instanceof DirectusError) throw fail(502, describeDirectusError(error, 'write'));
      throw error;
    }
  }

  async function directusUpsertNovel(slug, input) {
    const existing = await directusFindNovel(slug);
    const optionalFields = ['title_km', 'description_km', 'synopsis_km', 'tags_km'];
    const core = {
      slug,
      title: input.title,
      author: input.author,
      description: input.description !== undefined ? input.description : existing?.description ?? '',
      tags: input.tags !== undefined ? input.tags : existing?.tags ?? [],
      color: input.color || existing?.color || '#685443',
      status: input.status || existing?.status || defaultStatus,
    };
    const body = { ...core };
    if (input.titleKm !== undefined) body.title_km = input.titleKm || null;
    if (input.descriptionKm !== undefined) body.description_km = input.descriptionKm || null;
    if (input.synopsisKm !== undefined) body.synopsis_km = input.synopsisKm || null;
    if (input.tagsKm !== undefined) body.tags_km = input.tagsKm;

    let novel;
    if (existing) {
      const { slug: _slug, ...patch } = body;
      novel = await directusWriteItem(`/items/sdab_novels/${encodeURIComponent(existing.id)}`, 'PATCH', patch, optionalFields);
    } else {
      novel = await directusWriteItem('/items/sdab_novels', 'POST', body, optionalFields);
    }
    const novelId = novel?.id ?? existing?.id;
    if (novelId === undefined || novelId === null) throw fail(502, 'Invalid content service response');

    let coverId = existing?.cover && UUID.test(String(existing.cover)) ? String(existing.cover) : null;
    let coverChanged = false;
    if (input.cover) {
      const uploaded = await uploadDirectusFile(input.cover.data, input.cover.mime, `${slug}-cover${COVER_MIME_EXT[input.cover.mime]}`, `${input.title} cover`);
      const newCoverId = uploaded?.id;
      if (typeof newCoverId !== 'string' || !UUID.test(newCoverId)) throw fail(502, 'Invalid content service file response');
      await directusWriteItem(`/items/sdab_novels/${encodeURIComponent(novelId)}`, 'PATCH', { cover: newCoverId }, []);
      if (coverId && coverId !== newCoverId) await deleteDirectusFile(coverId);
      coverId = newCoverId;
      coverChanged = true;
    }
    return {
      action: existing ? 'updated' : 'created',
      id: novelId,
      slug,
      title: input.title,
      author: input.author,
      status: input.status || existing?.status || defaultStatus,
      hasCover: Boolean(coverId),
      coverChanged,
    };
  }

  async function directusUpsertChapter(slug, input) {
    const novel = await directusFindNovel(slug);
    if (!novel) throw fail(404, 'Create the novel first');
    const query = new URLSearchParams({
      'filter[novel][_eq]': String(novel.id),
      'filter[number][_eq]': String(input.number),
      fields: 'id,novel,number,title,duration,price,audio,has_text,status',
      limit: '2',
    });
    const rows = await directus.api('/items/sdab_chapters?' + query, {}, 'lookup');
    if (!Array.isArray(rows)) throw fail(502, 'Invalid content service response');
    if (rows.length > 1) throw fail(409, 'Duplicate chapter records exist for that number');
    const existing = rows[0] || null;

    const upload = await uploadDirectusFile(
      input.audio.data,
      input.audio.mime,
      `${slug}-${input.number}${input.audio.extension}`,
      `${input.title} — Chapter ${input.number}`
    );
    const audioId = upload?.id;
    if (typeof audioId !== 'string' || !UUID.test(audioId)) throw fail(502, 'Invalid content service file response');

    const optionalFields = ['title_km'];
    const body = {
      novel: novel.id,
      number: input.number,
      title: input.title,
      duration: input.duration,
      price: input.price,
      audio: audioId,
      has_text: Boolean(input.transcript),
      transcript: input.transcript,
      status: input.status,
    };
    if (input.titleKm !== undefined) body.title_km = input.titleKm || null;

    let chapter;
    try {
      if (existing) {
        const { novel: _novel, number: _number, ...patch } = body;
        chapter = await directusWriteItem(`/items/sdab_chapters/${encodeURIComponent(existing.id)}`, 'PATCH', patch, optionalFields);
      } else {
        chapter = await directusWriteItem('/items/sdab_chapters', 'POST', body, optionalFields);
      }
    } catch (error) {
      await deleteDirectusFile(audioId);
      throw error;
    }
    if (existing?.audio && UUID.test(String(existing.audio)) && String(existing.audio) !== audioId) {
      await deleteDirectusFile(String(existing.audio));
    }
    return {
      action: existing ? 'updated' : 'created',
      id: chapter?.id ?? existing?.id ?? null,
      number: input.number,
      title: input.title,
      duration: input.duration,
      price: input.price,
      status: input.status,
      hasText: Boolean(input.transcript),
      audio: audioId,
    };
  }

  async function directusPublish(slug, status) {
    const novel = await directusFindNovel(slug);
    if (!novel) throw fail(404, 'Novel not found');
    const chapters = await directusListNovelChapters(novel.id);
    const byNumber = new Map();
    for (const chapter of chapters) {
      if (Number.isInteger(chapter.number) && !byNumber.has(chapter.number)) byNumber.set(chapter.number, chapter);
    }
    const publishedChapters = [];
    if (status === 'published') {
      for (let number = 1; number <= 10000; number += 1) {
        const chapter = byNumber.get(number);
        if (!chapter) break;
        if (!chapter.audio || !UUID.test(String(chapter.audio))) break;
        publishedChapters.push(number);
        if (chapter.status !== 'published') {
          await directusWriteItem(`/items/sdab_chapters/${encodeURIComponent(chapter.id)}`, 'PATCH', { status: 'published' }, []);
        }
      }
    }
    await directusWriteItem(`/items/sdab_novels/${encodeURIComponent(novel.id)}`, 'PATCH', { status }, []);
    return { status, publishedChapters };
  }

  async function directusGetNovel(slug) {
    const novel = await directusFindNovel(slug);
    if (!novel) throw fail(404, 'Novel not found');
    const chapters = await directusListNovelChapters(novel.id);
    return {
      id: novel.id,
      slug: novel.slug,
      title: novel.title,
      author: novel.author,
      description: novel.description || '',
      tags: Array.isArray(novel.tags) ? novel.tags : [],
      color: novel.color || '#685443',
      status: novel.status,
      hasCover: Boolean(novel.cover && UUID.test(String(novel.cover))),
      chapters: chapters.map((chapter) => ({
        number: chapter.number,
        title: chapter.title,
        duration: chapter.duration,
        price: chapter.price,
        status: chapter.status,
        hasText: Boolean(chapter.has_text),
        audio: Boolean(chapter.audio && UUID.test(String(chapter.audio))),
      })),
    };
  }

  async function handle(req, res, pathname, method, send) {
    if (!pathname.startsWith('/api/ingest')) return false;
    authenticate(req);

    if (pathname === '/api/ingest' || pathname === '/api/ingest/') throw fail(404, 'Not found');
    if (pathname === '/api/ingest/status') {
      if (method !== 'GET' && method !== 'HEAD') throw fail(405, 'Method not allowed');
      return send(res, 200, {
        ok: true,
        mode: directusWritable ? 'directus' : 'local',
        directusWritable,
        defaultStatus,
        defaultPrice,
        maxAudioBytes,
        maxCoverBytes: COVER_MAX_BYTES,
        maxTranscriptBytes: MAX_TRANSCRIPT_BYTES,
        slugPattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
      });
    }

    if (pathname === '/api/ingest/novels' && method === 'POST') {
      const payload = await readPayload(req, { multipartLimit: COVER_MAX_BYTES + 2 * 1024 * 1024 });
      const slug = parseSlug(payload.data.slug);
      const input = parseNovelInput(payload, defaultStatus);
      const result = directusWritable ? await directusUpsertNovel(slug, input) : await local.upsertNovel(slug, input);
      onChanged();
      return send(res, result.action === 'created' ? 201 : 200, { ok: true, mode: directusWritable ? 'directus' : 'local', novel: result, action: result.action });
    }

    const match = /^\/api\/ingest\/novels\/([^/]+)(?:\/(chapters|publish))?$/.exec(pathname);
    if (!match) throw fail(404, 'Not found');
    let rawSlug;
    try {
      rawSlug = decodeURIComponent(match[1]);
    } catch {
      throw fail(400, 'Invalid novel slug');
    }
    const slug = parseSlug(rawSlug);
    const action = match[2] || '';

    if (!action) {
      if (method === 'GET' || method === 'HEAD') {
        const novel = directusWritable ? await directusGetNovel(slug) : local.getNovel(slug);
        return send(res, 200, { ok: true, mode: directusWritable ? 'directus' : 'local', novel });
      }
      if (method !== 'PUT' && method !== 'POST') throw fail(405, 'Method not allowed');
      const payload = await readPayload(req, { multipartLimit: COVER_MAX_BYTES + 2 * 1024 * 1024 });
      if (payload.data.slug !== undefined && parseSlug(payload.data.slug) !== slug) throw fail(400, 'Slug does not match URL');
      const input = parseNovelInput(payload, defaultStatus);
      const result = directusWritable ? await directusUpsertNovel(slug, input) : await local.upsertNovel(slug, input);
      onChanged();
      return send(res, result.action === 'created' ? 201 : 200, { ok: true, mode: directusWritable ? 'directus' : 'local', novel: result, action: result.action });
    }

    if (action === 'chapters') {
      if (method !== 'POST') throw fail(405, 'Method not allowed');
      const payload = await readPayload(req, { multipartLimit: maxAudioBytes + 2 * 1024 * 1024 });
      const input = parseChapterInput(payload, { defaultStatus, defaultPrice, maxAudioBytes });
      const result = directusWritable ? await directusUpsertChapter(slug, input) : await local.upsertChapter(slug, input);
      if (result.action !== 'unchanged') onChanged();
      return send(res, result.action === 'created' ? 201 : 200, {
        ok: true,
        mode: directusWritable ? 'directus' : 'local',
        chapter: result,
        action: result.action,
      });
    }

    if (action === 'publish') {
      if (method !== 'POST') throw fail(405, 'Method not allowed');
      const query = new URL(req.url, 'http://localhost').searchParams;
      let status = query.get('status') || 'published';
      if (method === 'POST' && !query.has('status')) {
        const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (contentType === 'application/json' || contentType === 'multipart/form-data') {
          const payload = await readPayload(req, { jsonLimit: 8192, multipartLimit: 8192 });
          if (payload.data.status !== undefined) status = String(payload.data.status).trim();
        }
      }
      if (!STATUSES.has(status)) throw fail(400, 'Invalid status');
      const result = directusWritable ? await directusPublish(slug, status) : await local.publish(slug, status);
      onChanged();
      return send(res, 200, { ok: true, mode: directusWritable ? 'directus' : 'local', slug, ...result });
    }

    throw fail(404, 'Not found');
  }

  return {
    configured: Boolean(token),
    mode: directusWritable ? 'directus' : 'local',
    directusWritable,
    handle,
    localCatalog: () => local.localCatalog(),
    localRoot: local.root,
  };
}

import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, mkdirSync, statSync, createReadStream, existsSync, realpathSync } from 'node:fs';
import { dirname, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { createCMS } from './directus.mjs';
import { createIngest } from './ingest.mjs';
import { createWallet } from './wallet.mjs';
import { createTurnstile } from './turnstile.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const derive = promisify(scrypt);
const DAY = 86400000;
const COOKIE = 'sdab_session';
const OAUTH_COOKIE = 'sdab_oauth_state';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const PERSON_NAME_MAX = 80;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TYPES = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.xml':'application/xml; charset=utf-8','.ico':'image/x-icon','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif','.mp3':'audio/mpeg','.m4a':'audio/mp4','.ogg':'audio/ogg','.wav':'audio/wav'};
const COMPRESSIBLE = new Set(['.html','.js','.mjs','.css','.json','.webmanifest','.svg','.txt']);
const COMPRESS_MIN_BYTES = 1024;
const COMPRESS_CACHE_MAX = 96;
function pickEncoding(header){
  if(typeof header!=='string'||!header)return null;
  let br=0,gzip=0,wildcard=0;
  for(const part of header.split(',')){
    const [rawName,...params]=part.trim().toLowerCase().split(';');
    const name=rawName.trim();if(!name)continue;
    let q=1;
    for(const p of params){
      const m=/^\s*q\s*=\s*([0-9.]+)\s*$/.exec(p);
      if(m)q=Number(m[1]);
    }
    if(!Number.isFinite(q))q=0;
    if(name==='br')br=Math.max(br,q);
    else if(name==='gzip'||name==='x-gzip')gzip=Math.max(gzip,q);
    else if(name==='*')wildcard=Math.max(wildcard,q);
  }
  if(br>0)return 'br';
  if(gzip>0)return 'gzip';
  if(wildcard>0)return 'gzip';
  return null;
}
function encodeBody(raw,encoding){
  if(encoding==='br')return brotliCompressSync(raw,{params:{[zlibConstants.BROTLI_PARAM_QUALITY]:5}});
  return gzipSync(raw,{level:6});
}
function etagMatches(header,etag){
  if(typeof header!=='string'||!header)return false;
  for(const part of header.split(',')){
    const candidate=part.trim();
    if(candidate==='*'||candidate===etag||candidate==='W/'+etag||etag==='W/'+candidate)return true;
  }
  return false;
}
function staticCachePolicy(rel){
  if(/^assets\/(icons|fonts|social)\//i.test(rel))return 'public, max-age=604800, stale-while-revalidate=2592000';
  if(/^assets\/(covers|screenshots)\//i.test(rel))return 'public, max-age=86400, stale-while-revalidate=604800';
  if(/^i18n\/locales\//i.test(rel))return 'public, max-age=300, stale-while-revalidate=60';
  return 'no-cache';
}
const AUTH_STATES = new Set(['sdabnovel-saved','sdabnovel-progress','sdabnovel-player','sdabnovel-days','sdabnovel-goal','sdabnovel-name','sdabnovel-cover','sdabnovel-avatar','sdabnovel-bio','sdabnovel-top4','sdabnovel-bookmarks','sdabnovel-recent-opened','sdabnovel-recent','sdabnovel-reader','sdabnovel-lang']);
const sha = value => createHash('sha256').update(value).digest('hex');
const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const fail = (status,message) => Object.assign(new Error(message),{status});
const assert = (condition,status,message) => { if (!condition) throw fail(status,message); };
const jsonFile = path => JSON.parse(readFileSync(path,'utf8'));
const publicUser = user => user ? {id:user.id,email:user.email,firstName:user.first_name??null,lastName:user.last_name??null} : null;
function parsePersonName(value){
  if(value===undefined||value===null) return null;
  assert(typeof value==='string',400,'Invalid name');
  const cleaned=value.trim().replace(/\s+/g,' ');
  assert(cleaned.length<=PERSON_NAME_MAX && !/[\u0000-\u001f\u007f]/.test(cleaned),400,'Invalid name');
  return cleaned||null;
}
function oauthPersonName(value){
  if(typeof value!=='string') return null;
  const cleaned=value.trim().replace(/\s+/g,' ').replace(/[\u0000-\u001f\u007f]/g,'');
  return cleaned?cleaned.slice(0,PERSON_NAME_MAX):null;
}
function safeNextPath(value){
  if(typeof value!=='string'||!value||value.length>512) return '/';
  if(!value.startsWith('/')||value.startsWith('//')||value.startsWith('/\\')) return '/';
  if(/[\\\u0000-\u001f\u007f]/.test(value)) return '/';
  try{
    const parsed=new URL(value,'https://sdabnovel.invalid');
    if(parsed.origin!=='https://sdabnovel.invalid'||!parsed.pathname.startsWith('/')) return '/';
    return parsed.pathname+parsed.search;
  }catch{return '/';}
}
function withAuthError(next,code){
  const url=new URL(safeNextPath(next),'https://sdabnovel.invalid');
  url.searchParams.set('auth','google');
  url.searchParams.set('authError',code);
  return url.pathname+url.search;
}

function safeFile(base, relative) {
  if (typeof relative !== 'string' || !relative || relative.includes('\\') || relative.includes('\0')) return null;
  const target=resolve(base,relative);
  if (!target.startsWith(base+sep)) return null;
  try {
    const real=realpathSync(target);
    if (!real.startsWith(realpathSync(base)+sep) || !statSync(real).isFile()) return null;
    return real;
  } catch {return null;}
}

function loadCatalog(mediaDir) {
  const books=jsonFile(resolve(ROOT,'server/catalog.json'));
  const catalog=new Map(books.map(b=>[b.slug,{...b,chapters:[]}]));
  const media=new Map();
  function addManifest(base, required=false) {
    const manifest=resolve(base,'catalog.json');
    if (!existsSync(manifest)) {
      if (required) throw Error('Missing built-in demo catalog');
      return;
    }
    const rows=jsonFile(manifest);
    assert(Array.isArray(rows),500,'Invalid media catalog');
    for (const row of rows) {
      const book=catalog.get(row.slug);
      assert(book && SLUG.test(row.slug) && Array.isArray(row.chapters) && row.chapters.length>0 && row.chapters.length<=10000,500,'Invalid media book');
      const chapters=row.chapters.map((c,i)=>{
        assert(typeof c.title==='string' && c.title.trim() && c.title.length<=200 && Number.isFinite(c.duration) && c.duration>0 && c.duration<=86400,500,'Invalid media chapter');
        const file=safeFile(base,c.audio);
        assert(file && ['.mp3','.m4a','.ogg','.wav'].includes(extname(file).toLowerCase()),500,'Missing or invalid audio file');
        const transcript=c.text ? safeFile(base,c.text) : null;
        assert(!c.text || (transcript && statSync(transcript).size<=1024*1024),500,'Missing or oversized text file');
        const key=row.slug+'/'+(i+1);
        media.set(key,{file,transcript});
        assert(c.price===undefined||(Number.isInteger(c.price)&&c.price>=0&&c.price<=100000000),500,'Invalid chapter price');
        return {no:i+1,title:c.title,duration:c.duration,paid:(c.price??0)>0,audioUrl:'/api/media/'+key,hasText:!!transcript};
      });
      catalog.set(row.slug,{...book,chapters,description:book.description});
    }
  }
  addManifest(resolve(ROOT,'server/demo-media'),true);
  if (mediaDir) addManifest(resolve(mediaDir));
  return {catalog,media,covers:new Map()};
}

function validateState(key,value,catalog) {
  assert(AUTH_STATES.has(key),400,'Unknown state key');
  if (value===null) return;
  assert(typeof value==='string' && value.length<=450000,400,'Invalid state value');
  const slug=s=>typeof s==='string' && catalog.has(s);
  if (key==='sdabnovel-name' || key==='sdabnovel-bio') {
    assert(value.length<=(key.endsWith('name')?24:160),400,'Profile text too long');
    return;
  }
  if (key==='sdabnovel-cover'||key==='sdabnovel-avatar') {
    assert((key.endsWith('cover')&&value.startsWith('art:')&&slug(value.slice(4))) || /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value),400,'Unsupported image');
    return;
  }
  if (key==='sdabnovel-goal') { assert(['0','15','30','60'].includes(value),400,'Invalid goal'); return; }
  if (key==='sdabnovel-lang') { assert(value==='en'||value==='km',400,'Invalid language'); return; }
  let v; try{v=JSON.parse(value)}catch{throw fail(400,'Invalid state JSON')}
  const speed=x=>[0.75,1,1.25,1.5,2].includes(x);
  const number=(x,max=86400000)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
  const progress=(x,s)=>plain(x)&&number(x.pos)&&speed(x.speed)&&Number.isInteger(x.ch)&&x.ch>0&&x.ch<=Math.max(1,catalog.get(s)?.chapters.length||10000);
  let ok=false;
  switch(key){
    case 'sdabnovel-saved': case 'sdabnovel-recent-opened': ok=Array.isArray(v)&&v.length<=catalog.size&&v.every(slug); break;
    case 'sdabnovel-top4': ok=Array.isArray(v)&&v.length<=4&&v.every(s=>s===''||slug(s));break;
    case 'sdabnovel-recent': ok=Array.isArray(v)&&v.length<=5&&v.every(s=>typeof s==='string'&&s.length<=120);break;
    case 'sdabnovel-player': ok=plain(v)&&slug(v.slug)&&progress(v,v.slug);break;
    case 'sdabnovel-progress': ok=plain(v)&&Object.keys(v).length<=catalog.size&&Object.entries(v).every(([s,x])=>slug(s)&&progress(x,s)&&number(x.updated,1e14));break;
    case 'sdabnovel-days': ok=plain(v)&&Object.keys(v).length<=4000&&Object.entries(v).every(([k,x])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&number(x,86400));break;
    case 'sdabnovel-bookmarks': ok=plain(v)&&Object.keys(v).length<=catalog.size&&Object.entries(v).every(([s,a])=>slug(s)&&Array.isArray(a)&&a.length<=20&&a.every(x=>plain(x)&&number(x.pos)&&Number.isInteger(x.ch)&&x.ch>0&&number(x.at,1e14)));break;
    case 'sdabnovel-reader': ok=plain(v)&&['paper','sepia','night'].includes(v.theme)&&[0,1,2].includes(v.size);break;
  }
  assert(ok,400,'Invalid state structure');
}

function rawBody(req,limit=8192){
  return new Promise((resolve,reject)=>{let size=0;const chunks=[];req.on('data',c=>{size+=c.length;if(size<=limit)chunks.push(c)});req.on('end',()=>size>limit?reject(fail(413,'Request too large')):resolve(Buffer.concat(chunks)));req.on('error',reject);});
}
function body(req,limit=1024*1024) {
  assert((req.headers['content-type']||'').split(';')[0]==='application/json',415,'Use application/json');
  return new Promise((resolveBody,reject)=>{
    let size=0;const chunks=[];
    req.on('data',c=>{size+=c.length;if(size<=limit)chunks.push(c);});
    req.on('end',()=>{
      if(size>limit) return reject(fail(413,'Request too large'));
      try{const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!plain(x))throw Error();resolveBody(x)}
      catch{reject(fail(400,'Invalid JSON object'))}
    });
    req.on('error',reject);
  });
}

export function createApp({dbPath=process.env.DB_PATH||resolve(ROOT,'.data/sdabnovel.sqlite'),mediaDir=process.env.MEDIA_DIR||resolve(ROOT,'media'),origin=process.env.APP_ORIGIN||null,production=process.env.NODE_ENV==='production',trustProxy=process.env.TRUST_PROXY==='true',cmsOptions={},ingestOptions={},paymentOptions={},googleOptions={},turnstileOptions={}}={}) {
  let normalizedOrigin=null;
  if(origin){
    const u=new URL(origin);
    if(u.pathname!=='/'||u.search||u.hash)throw Error('APP_ORIGIN must be an origin without path, query, or hash');
    if(production&&u.protocol!=='https:')throw Error('Production requires an HTTPS APP_ORIGIN');
    normalizedOrigin=u.origin;
  }else if(production){
    throw Error('Production requires an HTTPS APP_ORIGIN');
  }
  const googleClientId=typeof googleOptions.clientId==='string'?googleOptions.clientId.trim():(process.env.GOOGLE_CLIENT_ID||'').trim();
  const googleClientSecret=typeof googleOptions.clientSecret==='string'?googleOptions.clientSecret.trim():(process.env.GOOGLE_CLIENT_SECRET||'').trim();
  const googleConfigured=!!(googleClientId&&googleClientSecret);
  const googleFetch=typeof googleOptions.fetch==='function'?googleOptions.fetch:(...args)=>fetch(...args);
  const googleAuthEndpoint=googleOptions.authEndpoint||GOOGLE_AUTH_URL;
  const googleTokenEndpoint=googleOptions.tokenEndpoint||GOOGLE_TOKEN_URL;
  const googleUserinfoEndpoint=googleOptions.userinfoEndpoint||GOOGLE_USERINFO_URL;
  const turnstile=createTurnstile({...turnstileOptions,originHostname:normalizedOrigin?new URL(normalizedOrigin).hostname:''});
  const baseLocal=loadCatalog(mediaDir);
  const cms=createCMS(cmsOptions);
  let local=baseLocal;
  let ingestedSlugs=new Set();
  let ingest=null;
  const reloadIngested=()=>{
    const overlay=ingest?ingest.localCatalog():{catalog:new Map(),media:new Map(),covers:new Map()};
    const catalog=new Map(baseLocal.catalog);
    const media=new Map(baseLocal.media);
    const covers=new Map(baseLocal.covers);
    for(const [slug,book] of overlay.catalog)catalog.set(slug,book);
    for(const [key,item] of overlay.media)media.set(key,item);
    for(const [slug,file] of overlay.covers)covers.set(slug,file);
    local={catalog,media,covers};
    ingestedSlugs=new Set(overlay.catalog.keys());
  };
  ingest=createIngest({
    ...ingestOptions,
    mediaDir: ingestOptions.mediaDir ?? mediaDir,
    onChanged:()=>{
      cms?.invalidate();
      catalogEpoch++;
      catalogSnapshot=null;
      reloadIngested();
    }
  });
  reloadIngested();
  if(dbPath!==':memory:')mkdirSync(dirname(resolve(dbPath)),{recursive:true,mode:0o700});
  const db=new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,created INTEGER NOT NULL,first_name TEXT,last_name TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_exp ON sessions(expires);
    CREATE TABLE IF NOT EXISTS oauth_accounts(provider TEXT NOT NULL,provider_user_id TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,email TEXT,created INTEGER NOT NULL,PRIMARY KEY(provider,provider_user_id));
    CREATE INDEX IF NOT EXISTS oauth_accounts_user ON oauth_accounts(user_id);
    CREATE TABLE IF NOT EXISTS user_state(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,key TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(user_id,key));
    CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS comments_slug ON comments(slug,created);
    CREATE INDEX IF NOT EXISTS comments_created ON comments(created);
    CREATE TABLE IF NOT EXISTS ratings(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,slug TEXT NOT NULL,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 10),PRIMARY KEY(user_id,slug));
    CREATE INDEX IF NOT EXISTS ratings_slug ON ratings(slug,rating);
    CREATE TABLE IF NOT EXISTS listens(user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,chapter INTEGER NOT NULL,day TEXT NOT NULL,PRIMARY KEY(user_id,slug,chapter,day));
    CREATE INDEX IF NOT EXISTS listens_day_slug ON listens(day,slug);
    CREATE TABLE IF NOT EXISTS account_recovery_audit(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL CHECK(action IN ('reset-password','revoke-sessions')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS account_recovery_audit_no_update BEFORE UPDATE ON account_recovery_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS account_recovery_audit_no_delete BEFORE DELETE ON account_recovery_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
  `);
  const userColumns=db.prepare('PRAGMA table_info(users)').all().map(c=>c.name);
  if(!userColumns.includes('first_name')) db.exec('ALTER TABLE users ADD COLUMN first_name TEXT');
  if(!userColumns.includes('last_name')) db.exec('ALTER TABLE users ADD COLUMN last_name TEXT');
  const wallet=createWallet(db,{...paymentOptions,production});
  const defaultSalt=randomBytes(16).toString('hex');
  const limits=new Map();
  const limiter=(key,n,window)=>{
    const now=Date.now();
    if(limits.size>10000)for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
    if(limits.size>20000&&!limits.has(key))throw fail(429,'Try again later');
    let x=limits.get(key);if(!x||x.until<=now){x={n:0,until:now+window};limits.set(key,x)}
    assert(++x.n<=n,429,'Too many requests. Try again later.');
  };
  const cookieString=(name,value,maxAge)=>name+'='+value+'; Path=/; HttpOnly; SameSite=Lax'+(maxAge===null?'':'; Max-Age='+maxAge)+(production?'; Secure':'');
  const appendCookie=(res,value)=>{
    const existing=res.getHeader('Set-Cookie');
    if(!existing)res.setHeader('Set-Cookie',value);
    else res.setHeader('Set-Cookie',Array.isArray(existing)?[...existing,value]:[String(existing),value]);
  };
  const cookie=(res,token,maxAge)=>appendCookie(res,cookieString(COOKIE,token,maxAge));
  const cookieOf=(req,name)=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
  const tokenOf=req=>cookieOf(req,COOKIE);
  const googleRedirectUri=req=>googleOptions.redirectUri||((normalizedOrigin||((production?'https':'http')+'://'+(req.headers.host||'localhost')))+'/api/auth/google/callback');
  const redirect=(res,location)=>{res.writeHead(302,{'Location':location,'Cache-Control':'no-store'});res.end();};
  const getUser=req=>{
    const token=tokenOf(req);
    if(!/^[a-f0-9]{64}$/.test(token))return null;
    return publicUser(db.prepare('SELECT u.id,u.email,u.first_name,u.last_name FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').get(sha(token),Date.now()));
  };
  const requireUser=req=>{const u=getUser(req);assert(u,401,'Sign in first');return u};
  const state=id=>Object.fromEntries(db.prepare('SELECT key,value FROM user_state WHERE user_id=?').all(id).map(x=>[x.key,x.value]));
  const signIn=(res,id,remember=true)=>{
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    const token=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token),id,Date.now()+30*DAY);cookie(res,token,remember?30*86400:null);
  };
  const send=(res,status,value)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(value));
  };
  const isTrustedProxyAddr=addr=>{
    if(typeof addr!=='string')return false;
    const ip=addr.startsWith('::ffff:')?addr.slice(7):addr;
    return ip==='127.0.0.1'||ip==='::1'||/^10\./.test(ip)||/^192\.168\./.test(ip)||/^172\.(1[6-9]|2\d|3[01])\./.test(ip)||/^f[cd]/i.test(ip);
  };
  const clientIp=req=>{
    const remote=req.socket.remoteAddress||'unknown';
    if(!trustProxy||!isTrustedProxyAddr(remote))return remote;
    const realIp=typeof req.headers['x-real-ip']==='string'?req.headers['x-real-ip'].trim():'';
    if(realIp&&/^[0-9a-f:.]{3,45}$/i.test(realIp)&&!isTrustedProxyAddr(realIp))return realIp;
    const xff=typeof req.headers['x-forwarded-for']==='string'?req.headers['x-forwarded-for'].split(',').map(s=>s.trim()).filter(Boolean):[];
    for(let i=xff.length-1;i>=0;i--){
      if(/^[0-9a-f:.]{3,45}$/i.test(xff[i])&&!isTrustedProxyAddr(xff[i]))return xff[i];
    }
    return realIp||xff.at(-1)||remote;
  };
  const verifyOrigin=req=>{
    const provided=req.headers.origin;
    const scheme=production?'https':'http';
    const expected=normalizedOrigin||scheme+'://'+req.headers.host;
    // Browser mutations need same-origin. Non-browser clients must also send Origin.
    assert(provided===expected && req.headers['sec-fetch-site']!=='cross-site',403,'Invalid request origin');
  };
  const verifyTurnstile=async(req,token,action,scope='auth')=>{
    if(!turnstile.enabled)return;
    const result=await turnstile.verify(token,{action,remoteIp:clientIp(req)});
    if(result.ok)return;
    if(result.reason==='unavailable')throw fail(503,'Verification service unavailable. Please try again.');
    if(result.reason==='missing')throw fail(400,scope==='payment'?'Payment verification required':'Verification required');
    throw fail(400,scope==='payment'?'Payment verification failed. Please try again.':'Verification failed. Please try again.');
  };
  const comments=(slug)=>slug
    ? db.prepare("SELECT c.id,c.slug,c.text AS t,c.created AS at,COALESCE(NULLIF(s.value,''),'Reader') AS n FROM comments c LEFT JOIN user_state s ON c.user_id=s.user_id AND s.key='sdabnovel-name' WHERE c.slug=? ORDER BY c.created DESC LIMIT 100").all(slug)
    : db.prepare("SELECT c.id,c.slug,c.text AS t,c.created AS at,COALESCE(NULLIF(s.value,''),'Reader') AS n FROM comments c LEFT JOIN user_state s ON c.user_id=s.user_id AND s.key='sdabnovel-name' ORDER BY c.created DESC LIMIT 100").all();
  function stream(req,res,path,cache='no-store'){
    const size=statSync(path).size;
    let start=0,end=size-1,status=200;
    const headers={'Content-Type':TYPES[extname(path).toLowerCase()]||'application/octet-stream','Cache-Control':cache,'Accept-Ranges':'bytes'};
    if(req.headers.range){
      const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if(!match||(!match[1]&&!match[2])){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
      if(!match[1])start=Math.max(0,size-Number(match[2]));
      else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
      status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    }
    headers['Content-Length']=size?end-start+1:0;res.writeHead(status,headers);
    if(req.method==='HEAD'||!size)return res.end();
    const file=createReadStream(path,{start,end});file.on('error',()=>res.destroy());res.on('close',()=>file.destroy());file.pipe(res);
  }
  const compressedCache=new Map();
  function cachedCompressed(path,st,encoding){
    const key=path+'|'+st.size+'|'+Math.floor(st.mtimeMs)+'|'+encoding;
    const hit=compressedCache.get(key);
    if(hit)return hit;
    const body=encodeBody(readFileSync(path),encoding);
    compressedCache.set(key,body);
    if(compressedCache.size>COMPRESS_CACHE_MAX){
      const oldest=compressedCache.keys().next().value;
      if(oldest!==undefined)compressedCache.delete(oldest);
    }
    return body;
  }
  function streamRange(req,res,path,size,headers,start=0,end=size-1,status=200){
    headers['Content-Length']=size?end-start+1:0;
    res.writeHead(status,headers);
    if(req.method==='HEAD'||!size)return res.end();
    const file=createReadStream(path,{start,end});
    file.on('error',()=>res.destroy());res.on('close',()=>file.destroy());file.pipe(res);
  }
  function streamStatic(req,res,path,rel){
    const ext=extname(path).toLowerCase();
    const st=statSync(path),size=st.size;
    const etag='"'+size.toString(16)+'-'+Math.floor(st.mtimeMs).toString(16)+'"';
    const cache=staticCachePolicy(rel);
    const compressible=COMPRESSIBLE.has(ext);
    const headers={'Content-Type':TYPES[ext]||'application/octet-stream','Cache-Control':cache,'ETag':etag,'Accept-Ranges':'bytes'};
    if(compressible)headers['Vary']='Accept-Encoding';
    if(etagMatches(req.headers['if-none-match'],etag)){
      res.writeHead(304,{'Cache-Control':cache,'ETag':etag,...(compressible?{Vary:'Accept-Encoding'}:{})});
      return res.end();
    }
    if(req.headers.range){
      let start=0,end=size-1;
      const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if(!match||(!match[1]&&!match[2])){res.writeHead(416,{'Content-Range':'bytes */'+size,...(compressible?{Vary:'Accept-Encoding'}:{})});return res.end();}
      if(!match[1])start=Math.max(0,size-Number(match[2]));
      else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
      return streamRange(req,res,path,size,headers,start,end,206);
    }
    const encoding=compressible&&size>=COMPRESS_MIN_BYTES?pickEncoding(req.headers['accept-encoding']):null;
    if(encoding){
      const body=cachedCompressed(path,st,encoding);
      headers['Content-Encoding']=encoding;headers['Content-Length']=body.length;
      res.writeHead(200,headers);
      return res.end(req.method==='HEAD'?undefined:body);
    }
    return streamRange(req,res,path,size,headers);
  }
  let knownRemoteCatalog=null,catalogEpoch=0,remoteCatalogStamp=0,catalogSnapshot=null;
  const adoptRemote=remote=>{
    if(remote&&remote!==knownRemoteCatalog){
      knownRemoteCatalog=remote;remoteCatalogStamp++;catalogEpoch++;
    }
  };
  const catalogResponse=books=>{
    const day=new Date().toISOString().slice(0,10);
    const key=day+':'+catalogEpoch+':'+remoteCatalogStamp;
    if(catalogSnapshot&&catalogSnapshot.key===key)return catalogSnapshot;
    const counts=Object.fromEntries(db.prepare('SELECT slug,COUNT(*) AS n FROM listens WHERE day=? GROUP BY slug').all(day).map(x=>[x.slug,x.n]));
    const ratings=Object.fromEntries(db.prepare('SELECT slug,AVG(rating) AS average,COUNT(*) AS count FROM ratings GROUP BY slug').all().map(x=>[x.slug,x]));
    const raw=Buffer.from(JSON.stringify({books:[...books.values()].map(b=>({...b,listens:counts[b.slug]||0,rating:ratings[b.slug]?.average??null,ratingCount:ratings[b.slug]?.count||0}))}),'utf8');
    catalogSnapshot={key,raw,etag:'"catalog-'+createHash('sha1').update(raw).digest('hex')+'"',encoded:Object.create(null)};
    return catalogSnapshot;
  };
  const csp="default-src 'self'; script-src 'self' 'sha256-x3XApy81Yvkb1iFRTQUXr5fwNFPfj77JhFd1hsnjdsA=' 'sha256-8bHTk3/GPevE8vuB6pOtmpo81fnle50Cx9pbhpQurnc=' 'sha256-Ord3S7cu4XFdiBvb0sVWvWmP3OqJLQCiicFwUloEmYo=' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'";
  const siteOrigin=normalizedOrigin||'https://sdabnovel.com';
  const contentSignalsPolicy=`# As a condition of accessing this website, you agree to abide by the following
# content signals:

# (a)  If a content-signal = yes, you may collect content for the corresponding
#      use.
# (b)  If a content-signal = no, you may not collect content for the
#      corresponding use.
# (c)  If the website operator does not include a content signal for a
#      corresponding use, the website operator neither grants nor restricts
#      permission via content signal with respect to the corresponding use.

# The content signals and their meanings are:

# search:   building a search index and providing search results (e.g., returning
#           hyperlinks and short excerpts from your website's contents). Search does not
#           include providing AI-generated search summaries.
# ai-input: inputting content into one or more AI models (e.g., retrieval
#           augmented generation, grounding, or other real-time taking of content for
#           generative AI search answers).
# ai-train: training or fine-tuning AI models.

# ANY RESTRICTIONS EXPRESSED VIA CONTENT SIGNALS ARE EXPRESS RESERVATIONS OF
# RIGHTS UNDER ARTICLE 4 OF THE EUROPEAN UNION DIRECTIVE 2019/790 ON COPYRIGHT
# AND RELATED RIGHTS IN THE DIGITAL SINGLE MARKET.
`;
  const robotsTxt=`${contentSignalsPolicy}
# SdabNovel robots.txt
User-agent: *
Allow: /
Disallow: /api/
Disallow: /payment/
Disallow: /success
Disallow: /demo.html
Disallow: /*?
Sitemap: ${siteOrigin}/sitemap.xml
`;
  const publicRoutes=['/','/privacy','/terms','/support','/refund'];
  const sitemapXml=`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${publicRoutes.map(route=>`  <url><loc>${siteOrigin}${route==='/'?'/':route}</loc></url>`).join('\n')}\n</urlset>\n`;
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',csp);
    try{
      const parsedUrl=new URL(req.url,'http://localhost');
      const {pathname}=parsedUrl;
      const method=req.method;
      if(pathname.startsWith('/api/'))res.setHeader('X-Robots-Tag','noindex, nofollow');
      if(!pathname.startsWith('/api/')){
        assert(['GET','HEAD'].includes(method),405,'Method not allowed');
        let decodedPath;
        try{decodedPath=decodeURIComponent(pathname);}catch{throw fail(400,'Invalid URL encoding');}
        const cleanPath=decodedPath.replace(/^\//,'').replace(/\/$/,'');
        if(cleanPath==='robots.txt'){
          res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600','Content-Length':Buffer.byteLength(robotsTxt)});
          return res.end(method==='HEAD'?undefined:robotsTxt);
        }
        if(cleanPath==='sitemap.xml'){
          res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=3600','Content-Length':Buffer.byteLength(sitemapXml)});
          return res.end(method==='HEAD'?undefined:sitemapXml);
        }
        const isPrivatePage=cleanPath==='payment/success'||cleanPath==='success'||cleanPath==='success.html'||cleanPath==='demo.html'||cleanPath==='demo';
        if(isPrivatePage)res.setHeader('X-Robots-Tag','noindex, nofollow');
        else if(parsedUrl.search)res.setHeader('X-Robots-Tag','noindex, follow');
        if(cleanPath==='favicon.ico'){
          const icon=safeFile(ROOT,'assets/icons/favicon.ico');assert(icon,404,'Not found');
          return streamStatic(req,res,icon,'assets/icons/favicon.ico');
        }
        const staticPages=new Map([['terms','terms.html'],['privacy','privacy.html'],['refund','refund.html'],['support','support.html'],['payment/success','success.html']]);
        const path=cleanPath?(staticPages.get(cleanPath)||cleanPath):'index.html';
        assert(['index.html','app.js','api-client.mjs','styles.css','sw.js','manifest.webmanifest','success.html','success.js','success.css','demo.html','terms.html','privacy.html','refund.html','support.html'].includes(path)||/^assets\/(covers|icons|screenshots|social)\/[a-z0-9_.-]+$/i.test(path)||/^assets\/fonts\/[a-z0-9_.-]+$/i.test(path)||/^i18n\/(?!.*\.\.)[a-z0-9_./-]+$/i.test(path),404,'Not found');
        const file=safeFile(ROOT,path);assert(file,404,'Not found');
        return streamStatic(req,res,file,path);
      }
      // KHQRPay webhook: signature is verified against the raw body before any
      // JSON parsing, and there is no browser Origin header on provider calls.
      if(pathname==='/api/payment/khqrpay/webhook'&&method==='POST'){
        const raw=await rawBody(req,32768);
        return send(res,200,wallet.handleWebhook(raw,req.headers));
      }
      // Sastra/automation ingest: authenticated with a bearer token instead of
      // a browser Origin header, and handled before the Origin check.
      if(pathname==='/api/ingest'||pathname.startsWith('/api/ingest/')){
        if(await ingest.handle(req,res,pathname,method,send))return;
      }
      if(!['GET','HEAD'].includes(method))verifyOrigin(req);
      if(pathname==='/api/auth/google/start'&&method==='GET'){
        limiter('oauth-start:'+clientIp(req),30,15*60000);
        const next=safeNextPath(parsedUrl.searchParams.get('next'));
        const remember=parsedUrl.searchParams.get('remember')!=='0';
        if(!googleConfigured)return redirect(res,withAuthError(next,'not_configured'));
        const state=randomBytes(24).toString('base64url');
        const verifier=randomBytes(32).toString('base64url');
        const challenge=createHash('sha256').update(verifier).digest('base64url');
        const payload=Buffer.from(JSON.stringify({state,next,verifier,remember}),'utf8').toString('base64url');
        appendCookie(res,cookieString(OAUTH_COOKIE,payload,600));
        const target=new URL(googleAuthEndpoint);
        target.searchParams.set('client_id',googleClientId);
        target.searchParams.set('redirect_uri',googleRedirectUri(req));
        target.searchParams.set('response_type','code');
        target.searchParams.set('scope','openid email profile');
        target.searchParams.set('state',state);
        target.searchParams.set('code_challenge',challenge);
        target.searchParams.set('code_challenge_method','S256');
        target.searchParams.set('prompt','select_account');
        target.searchParams.set('access_type','online');
        return redirect(res,target.toString());
      }
      if(pathname==='/api/auth/google/callback'&&method==='GET'){
        const stateParam=parsedUrl.searchParams.get('state')||'';
        const code=parsedUrl.searchParams.get('code')||'';
        const oauthError=parsedUrl.searchParams.get('error')||'';
        let payload=null;
        const rawState=cookieOf(req,OAUTH_COOKIE);
        if(rawState&&rawState.length<=2048&&/^[A-Za-z0-9_-]+$/.test(rawState)){
          try{
            const parsed=JSON.parse(Buffer.from(rawState,'base64url').toString('utf8'));
            if(plain(parsed))payload=parsed;
          }catch{}
        }
        const next=safeNextPath(payload&&payload.next);
        const finish=errorCode=>{
          appendCookie(res,cookieString(OAUTH_COOKIE,'',0));
          return redirect(res,errorCode?withAuthError(next,errorCode):next);
        };
        try{limiter('oauth-callback:'+clientIp(req),60,15*60000);}catch{return finish('unavailable');}
        if(!googleConfigured)return finish('not_configured');
        if(oauthError)return finish(oauthError==='access_denied'?'access_denied':'oauth_failed');
        const expected=typeof payload?.state==='string'?payload.state:'';
        const verifier=typeof payload?.verifier==='string'?payload.verifier:'';
        const stateOk=!!(expected&&stateParam&&expected.length===stateParam.length&&timingSafeEqual(Buffer.from(expected),Buffer.from(stateParam)));
        if(!stateOk||verifier.length<40||verifier.length>128)return finish('invalid_state');
        if(!code||code.length>4096)return finish('oauth_failed');
        let profile=null;
        try{
          const tokenRes=await googleFetch(googleTokenEndpoint,{
            method:'POST',
            headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'},
            body:new URLSearchParams({
              code,
              client_id:googleClientId,
              client_secret:googleClientSecret,
              redirect_uri:googleRedirectUri(req),
              grant_type:'authorization_code',
              code_verifier:verifier
            }).toString(),
            signal:AbortSignal.timeout(10000)
          });
          if(!tokenRes.ok)return finish('oauth_failed');
          const tokenData=await tokenRes.json().catch(()=>null);
          const accessToken=tokenData&&typeof tokenData.access_token==='string'?tokenData.access_token:'';
          if(!accessToken||accessToken.length>4096)return finish('oauth_failed');
          const userRes=await googleFetch(googleUserinfoEndpoint,{
            method:'GET',
            headers:{Authorization:'Bearer '+accessToken,'Accept':'application/json'},
            signal:AbortSignal.timeout(10000)
          });
          if(!userRes.ok)return finish('oauth_failed');
          profile=await userRes.json().catch(()=>null);
        }catch(error){
          console.error('[google-oauth]',error?.name||'request failed');
          return finish('unavailable');
        }
        const sub=profile&&typeof profile.sub==='string'?profile.sub.trim():'';
        const rawEmail=profile&&typeof profile.email==='string'?profile.email.trim().toLowerCase():'';
        const verified=!!profile&&(profile.email_verified===true||profile.email_verified==='true');
        if(!sub||sub.length>255||!rawEmail||rawEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail))return finish('oauth_failed');
        if(!verified)return finish('email_unverified');
        const given=oauthPersonName(profile.given_name);
        const family=oauthPersonName(profile.family_name);
        let userId='';
        try{
          const linked=db.prepare('SELECT user_id FROM oauth_accounts WHERE provider=? AND provider_user_id=?').get('google',sub);
          if(linked){
            userId=linked.user_id;
            if(given)db.prepare("UPDATE users SET first_name=COALESCE(NULLIF(first_name,''),?) WHERE id=?").run(given,userId);
            if(family)db.prepare("UPDATE users SET last_name=COALESCE(NULLIF(last_name,''),?) WHERE id=?").run(family,userId);
            db.prepare('UPDATE oauth_accounts SET email=? WHERE provider=? AND provider_user_id=? AND (email IS NULL OR email<>?)').run(rawEmail,'google',sub,rawEmail);
          }else{
            const existing=db.prepare('SELECT id FROM users WHERE email=?').get(rawEmail);
            if(existing){
              userId=existing.id;
              const other=db.prepare('SELECT provider_user_id FROM oauth_accounts WHERE provider=? AND user_id=?').get('google',userId);
              if(other&&other.provider_user_id!==sub)return finish('oauth_failed');
              db.exec('BEGIN');
              try{
                if(!other)db.prepare('INSERT INTO oauth_accounts(provider,provider_user_id,user_id,email,created) VALUES(?,?,?,?,?)').run('google',sub,userId,rawEmail,Date.now());
                if(given)db.prepare("UPDATE users SET first_name=COALESCE(NULLIF(first_name,''),?) WHERE id=?").run(given,userId);
                if(family)db.prepare("UPDATE users SET last_name=COALESCE(NULLIF(last_name,''),?) WHERE id=?").run(family,userId);
                db.exec('COMMIT');
              }catch(e){db.exec('ROLLBACK');throw e;}
            }else{
              const newId=randomUUID();
              const salt=randomBytes(16).toString('hex');
              const hash=createHash('sha512').update(randomBytes(32)).digest('hex');
              db.exec('BEGIN');
              try{
                db.prepare('INSERT INTO users(id,email,salt,hash,created,first_name,last_name) VALUES(?,?,?,?,?,?,?)').run(newId,rawEmail,salt,hash,Date.now(),given,family);
                db.prepare('INSERT INTO oauth_accounts(provider,provider_user_id,user_id,email,created) VALUES(?,?,?,?,?)').run('google',sub,newId,rawEmail,Date.now());
                db.exec('COMMIT');
              }catch(e){db.exec('ROLLBACK');throw e;}
              userId=newId;
            }
          }
          const account=db.prepare('SELECT id FROM users WHERE id=?').get(userId);
          if(!account)return finish('oauth_failed');
          signIn(res,userId,payload?.remember!==false);
          return finish(null);
        }catch(error){
          console.error('[google-oauth]',error?.message||'account failed');
          return finish('oauth_failed');
        }
      }
      if(pathname==='/api/subscription/orders'&&method==='POST'){
        const user=requireUser(req);limiter('sub-order:'+user.id,10,60000);
        const data=req.headers['content-type']?await body(req,4096):{};
        if(turnstile.enabled&&turnstile.protectPayment)await verifyTurnstile(req,data.turnstileToken,'checkout','payment');
        const result=await wallet.createSubscriptionOrderResult(user.id,{planId:data.planId,orderId:data.orderId});
        return send(res,result.statusCode||201,result.payload);
      }
      const subOrderMatch=/^\/api\/subscription\/orders\/([A-Za-z0-9_-]{1,100})$/.exec(pathname);
      if(subOrderMatch&&method==='GET'){
        const user=requireUser(req);
        const order=wallet.getSubscriptionOrder(user.id,subOrderMatch[1]);
        assert(order,404,'Subscription order not found');
        return send(res,200,order);
      }
      // Resolve live published catalogue for CMS-dependent catalog/media operations.
      // Keep local state, comments, ratings, subscriptions, and bundled demo playback decoupled from CMS outages.
      let catalog=local.catalog,media=local.media,covers=local.covers;
      const applyRemote=remote=>{
        const keepLocal=slug=>slug==='lantern-at-dawn'||ingestedSlugs.has(slug);
        const merged=new Map([...local.catalog].map(([slug,b])=>[slug,keepLocal(slug)?b:{...b,chapters:[]}]));
        const mergedMedia=new Map([...local.media].filter(([key])=>keepLocal(key.split('/')[0])));
        const mergedCovers=new Map(local.covers);
        for(const [slug,b] of remote.books)merged.set(slug,b);
        for(const [key,item] of remote.media)mergedMedia.set(key,item);
        for(const [slug,asset] of remote.covers)mergedCovers.set(slug,asset);
        return {catalog:merged,media:mergedMedia,covers:mergedCovers};
      };
      const match=pathname.startsWith('/api/')?/^\/api\/(media|text|books)\/([a-z0-9-]+)(?:\/(\d+|comments|listens|rating|access))?$/.exec(pathname):null;
      const isLocalDemoSlug=match&&match[2]==='lantern-at-dawn';
      const isSocialOnly=match&&match[1]==='books'&&(match[3]==='comments'||match[3]==='rating');
      const needsStrictCms=!!cms&&(
        pathname==='/api/catalog'||
        pathname.startsWith('/api/covers/')||
        (match&&!isLocalDemoSlug&&!isSocialOnly)
      );
      if(needsStrictCms){
        const remote=await cms.refresh();
        adoptRemote(remote);
        ({catalog,media,covers}=applyRemote(remote));
      }else if(cms&&(pathname==='/api/state'||pathname==='/api/subscription'||isSocialOnly)){
        if(knownRemoteCatalog){
          // Serve immediately from the last known published snapshot while a
          // background refresh (deduped and TTL-bound by the CMS layer) runs.
          ({catalog,media,covers}=applyRemote(knownRemoteCatalog));
          void cms.refresh().then(remote=>{adoptRemote(remote);}).catch(()=>{});
        }else{
          // First touch: give an available CMS a short bounded window so new
          // remote slugs and eligibility are present, but never let a slow or
          // unreachable CMS block local state/social/subscription responses.
          let timer=null;
          const flight=cms.refresh().then(remote=>{adoptRemote(remote);return remote;});
          flight.catch(()=>{});
          try{
            const remote=await Promise.race([
              flight,
              new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('CMS refresh timeout'),{soft:true})),800);})
            ]);
            ({catalog,media,covers}=applyRemote(remote));
          }catch{
            if(knownRemoteCatalog)({catalog,media,covers}=applyRemote(knownRemoteCatalog));
          }finally{
            if(timer)clearTimeout(timer);
          }
        }
      }
      if(pathname==='/api/subscription'&&method==='GET')return send(res,200,wallet.subscriptionSnapshot(getUser(req)?.id||null,[...catalog.values()]));
      const checkAccess=(book,chapter)=>{
        const item=book.chapters.find(c=>c.no===chapter);assert(item,404,'Chapter not available');
        if(!item.paid)return;
        const user=requireUser(req);assert(wallet.canAccess(user.id,book.slug,chapter),402,'Subscribe to the Monthly Pass to unlock this chapter');
      };
      const coverMatch=/^\/api\/covers\/([a-z0-9-]+)$/.exec(pathname);
      if(coverMatch&&['GET','HEAD'].includes(method)){
        const asset=covers.get(coverMatch[1]);assert(asset,404,'Cover not found');
        if(cms&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(asset))){
          return await cms.stream(req,res,asset,'cover');
        }
        const root=resolve(mediaDir);
        const target=resolve(String(asset));
        assert(target.startsWith(root+sep)&&existsSync(target)&&statSync(target).isFile(),404,'Cover not found');
        return stream(req,res,target,'public, max-age=86400, stale-while-revalidate=604800');
      }
      if(pathname==='/api/health'&&method==='GET')return send(res,200,{ok:true});
      if(pathname==='/api/ready'&&method==='GET'){
        let dbOk=true;try{db.prepare('SELECT 1').get();}catch{dbOk=false;}
        const cmsStatus=cms?cms.status():{configured:false};
        const cmsOk=!cms||cmsStatus.warm||!cmsStatus.lastError;
        const ready=dbOk&&cmsOk;
        return send(res,ready?200:503,{ok:ready,ready,checks:{db:dbOk?'ok':'error',wallet:wallet.enabled?'enabled':'disabled',cms:cmsStatus,ingest:{configured:ingest.configured,mode:ingest.mode}}});
      }
      if(pathname==='/api/catalog'&&['GET','HEAD'].includes(method)){
        const snapshot=catalogResponse(catalog);
        const cacheControl='public, max-age=0, must-revalidate';
        if(etagMatches(req.headers['if-none-match'],snapshot.etag)){
          res.writeHead(304,{'Cache-Control':cacheControl,'Vary':'Accept-Encoding','ETag':snapshot.etag});
          return res.end();
        }
        const encoding=snapshot.raw.length>=COMPRESS_MIN_BYTES?pickEncoding(req.headers['accept-encoding']):null;
        const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':cacheControl,'Vary':'Accept-Encoding','ETag':snapshot.etag};
        let body=snapshot.raw;
        if(encoding){
          if(!snapshot.encoded[encoding])snapshot.encoded[encoding]=encodeBody(snapshot.raw,encoding);
          body=snapshot.encoded[encoding];headers['Content-Encoding']=encoding;
        }
        headers['Content-Length']=body.length;
        res.writeHead(200,headers);
        return res.end(method==='HEAD'?undefined:body);
      }
      if(pathname==='/api/session'&&['GET','POST'].includes(method)){
        const user=getUser(req);return send(res,200,{user,state:user?state(user.id):{},google:googleConfigured,turnstile:turnstile.publicConfig()});
      }
      if(['/api/auth/register','/api/auth/login'].includes(pathname)&&method==='POST'){
        const ip=clientIp(req);limiter('auth-ip:'+ip,30,15*60000);
        const {email:raw,password,remember,firstName:rawFirst,lastName:rawLast,turnstileToken}=await body(req,8192);
        const email=typeof raw==='string'?raw.trim().toLowerCase():'';
        assert(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&typeof password==='string'&&password.length<=128&&password.length>=12,400,'Enter an email and a password of 12–128 characters');
        limiter('auth-email:'+email,10,15*60000);
        if(pathname.endsWith('register')){
          const firstName=parsePersonName(rawFirst),lastName=parsePersonName(rawLast);
          await verifyTurnstile(req,turnstileToken,'signup');
          assert(!db.prepare('SELECT id FROM users WHERE email=?').get(email),409,'Account already exists. Sign in instead.');
          const salt=randomBytes(16).toString('hex'),hash=(await derive(password,salt,64)).toString('hex'),id=randomUUID();
          try{db.prepare('INSERT INTO users(id,email,salt,hash,created,first_name,last_name) VALUES(?,?,?,?,?,?,?)').run(id,email,salt,hash,Date.now(),firstName,lastName)}catch(e){if(String(e.message).includes('UNIQUE'))throw fail(409,'Account already exists. Sign in instead.');throw e}
          signIn(res,id,remember!==false);return send(res,201,{user:{id,email,firstName,lastName}});
        }
        await verifyTurnstile(req,turnstileToken,'signin');
        const user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const hash=await derive(password,user?.salt||defaultSalt,64);
        assert(user&&timingSafeEqual(hash,Buffer.from(user.hash,'hex')),401,'Incorrect email or password');
        // Rotate the current session on login.
        const old=tokenOf(req);if(old)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(old));
        signIn(res,user.id,remember!==false);return send(res,200,{user:publicUser(user)});
      }
      if(pathname==='/api/auth/logout'&&method==='POST'){
        const token=tokenOf(req);if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(token));
        cookie(res,'',0);return send(res,200,{ok:true});
      }
      if(pathname==='/api/state'&&method==='PATCH'){
        const user=requireUser(req);limiter('state:'+user.id,240,60000);
        const {changes}=await body(req);
        assert(plain(changes)&&Object.keys(changes).length>0&&Object.keys(changes).length<=AUTH_STATES.size,400,'Invalid changes');
        for(const [key,value] of Object.entries(changes))validateState(key,value,catalog);
        db.exec('BEGIN');try{
          for(const [key,value] of Object.entries(changes)){
            if(value===null)db.prepare('DELETE FROM user_state WHERE user_id=? AND key=?').run(user.id,key);
            else db.prepare('INSERT INTO user_state VALUES(?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value').run(user.id,key,value);
          }
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e}
        return send(res,200,{ok:true});
      }
      const routeMatch=/^\/api\/(media|text|books)\/([a-z0-9-]+)(?:\/(\d+|comments|listens|rating|access))?$/.exec(pathname);
      if(pathname==='/api/community'&&method==='GET')return send(res,200,{comments:comments(null)});
      if(routeMatch){
        const [,kind,slug,part]=routeMatch;assert(catalog.has(slug),404,'Book not found');
        if(kind==='media'||kind==='text'){
          assert(['GET','HEAD'].includes(method),405,'Method not allowed');
          const item=media.get(slug+'/'+part);assert(item,404,'Chapter not available');
          checkAccess(catalog.get(slug),Number(part));
          if(kind==='media')return item.asset?await cms.stream(req,res,item.asset,'audio'):stream(req,res,item.file);
          if(item.asset){const text=await cms.transcript(item);assert(text,404,'Chapter text not available');return send(res,200,{text});}
          assert(item.transcript,404,'Chapter text not available');
          return send(res,200,{text:readFileSync(item.transcript,'utf8')});
        }
        if(kind==='books'&&part==='access'&&method==='GET')return send(res,200,wallet.access(getUser(req)?.id,catalog.get(slug)));
        if(kind==='books'&&part==='comments'){
          if(method==='GET')return send(res,200,{comments:comments(slug).reverse()});
          if(method==='POST'){
            const user=requireUser(req);limiter('comments:'+user.id,12,60000);
            const {text}=await body(req,4096);assert(typeof text==='string'&&text.trim().length>0&&text.trim().length<=240,400,'Comment must be 1–240 characters');
            const id=randomUUID();db.prepare('INSERT INTO comments VALUES(?,?,?,?,?)').run(id,user.id,slug,text.trim(),Date.now());
            return send(res,201,{comments:comments(slug).reverse()});
          }
        }
        if(kind==='books'&&part==='rating'){
          const user=getUser(req);
          const result=()=>({...db.prepare('SELECT AVG(rating) AS average,COUNT(*) AS count FROM ratings WHERE slug=?').get(slug),mine:user?db.prepare('SELECT rating FROM ratings WHERE slug=? AND user_id=?').get(slug,user.id)?.rating??null:null});
          if(method==='GET'||method==='POST')return send(res,200,result());
          if(method==='PUT'){
            assert(user,401,'Sign in first');limiter('rating:'+user.id,30,60000);
            const {rating}=await body(req,1024);assert(Number.isInteger(rating)&&rating>=1&&rating<=10,400,'Rating must be 1–10');
            db.prepare('INSERT INTO ratings VALUES(?,?,?) ON CONFLICT(user_id,slug) DO UPDATE SET rating=excluded.rating').run(user.id,slug,rating);
            catalogEpoch++;
            return send(res,200,result());
          }
        }
        if(kind==='books'&&part==='listens'&&method==='POST'){
          const user=requireUser(req);limiter('listen:'+user.id,60,60000);const {chapter}=await body(req,1024);
          assert(Number.isInteger(chapter)&&media.has(slug+'/'+chapter),400,'Chapter not available');
          checkAccess(catalog.get(slug),chapter);
          const inserted=db.prepare('INSERT OR IGNORE INTO listens VALUES(?,?,?,?)').run(user.id,slug,chapter,new Date().toISOString().slice(0,10));
          if(inserted.changes)catalogEpoch++;
          return send(res,200,{ok:true});
        }
      }
      throw fail(404,'Not found');
    }catch(e){
      if(res.headersSent)return res.destroy();
      if(!e.status)console.error(e);
      if(Number.isFinite(e.retryAfter)&&e.retryAfter>0)res.setHeader('Retry-After',String(Math.ceil(e.retryAfter)));
      send(res,e.status||500,{error:e.status?e.message:'Internal server error'});
    }
  });
  server.requestTimeout=600000;server.headersTimeout=60000;
  const expiryTimer=wallet.enabled?setInterval(()=>void wallet.processDueExpiryChecks().catch(err=>console.error('[khqrpay-expiry]',err?.message||err)),60000):null;
  expiryTimer?.unref();
  server.on('close',()=>{clearInterval(expiryTimer);wallet.close();db.close();});
  return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4176),host=process.env.HOST||'127.0.0.1';
  const server=createApp();server.listen(port,host,()=>console.log('SdabNovel listening on http://'+host+':'+port));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
}

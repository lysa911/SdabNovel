import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, mkdirSync, statSync, createReadStream, existsSync, realpathSync } from 'node:fs';
import { dirname, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCMS } from './directus.mjs';
import { createWallet } from './wallet.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const derive = promisify(scrypt);
const DAY = 86400000;
const COOKIE = 'sdab_session';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TYPES = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.mp3':'audio/mpeg','.m4a':'audio/mp4','.ogg':'audio/ogg','.wav':'audio/wav'};
const AUTH_STATES = new Set(['sdabnovel-saved','sdabnovel-progress','sdabnovel-player','sdabnovel-days','sdabnovel-goal','sdabnovel-name','sdabnovel-cover','sdabnovel-avatar','sdabnovel-bio','sdabnovel-top4','sdabnovel-bookmarks','sdabnovel-recent-opened','sdabnovel-recent','sdabnovel-reader']);
const sha = value => createHash('sha256').update(value).digest('hex');
const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const fail = (status,message) => Object.assign(new Error(message),{status});
const assert = (condition,status,message) => { if (!condition) throw fail(status,message); };
const jsonFile = path => JSON.parse(readFileSync(path,'utf8'));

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
        return {no:i+1,title:c.title,duration:c.duration,price:c.price??0,audioUrl:'/api/media/'+key,hasText:!!transcript};
      });
      assert(row.bookPrice===undefined||row.bookPrice===null||(Number.isInteger(row.bookPrice)&&row.bookPrice>=0&&row.bookPrice<=100000000),500,'Invalid book price');
      catalog.set(row.slug,{...book,chapters,bookPrice:row.bookPrice??null,description:book.description});
    }
  }
  addManifest(resolve(ROOT,'server/demo-media'),true);
  if (mediaDir) addManifest(resolve(mediaDir));
  return {catalog,media};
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

export function createApp({dbPath=process.env.DB_PATH||resolve(ROOT,'.data/sdabnovel.sqlite'),mediaDir=process.env.MEDIA_DIR||resolve(ROOT,'media'),origin=process.env.APP_ORIGIN||null,production=process.env.NODE_ENV==='production',trustProxy=process.env.TRUST_PROXY==='true',cmsOptions={},paymentOptions={}}={}) {
  let normalizedOrigin=null;
  if(origin){
    const u=new URL(origin);
    if(u.pathname!=='/'||u.search||u.hash)throw Error('APP_ORIGIN must be an origin without path, query, or hash');
    if(production&&u.protocol!=='https:')throw Error('Production requires an HTTPS APP_ORIGIN');
    normalizedOrigin=u.origin;
  }else if(production){
    throw Error('Production requires an HTTPS APP_ORIGIN');
  }
  const local=loadCatalog(mediaDir);
  const cms=createCMS(cmsOptions);
  if(dbPath!==':memory:')mkdirSync(dirname(resolve(dbPath)),{recursive:true,mode:0o700});
  const db=new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_exp ON sessions(expires);
    CREATE TABLE IF NOT EXISTS user_state(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,key TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(user_id,key));
    CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS comments_slug ON comments(slug,created);
    CREATE TABLE IF NOT EXISTS ratings(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,slug TEXT NOT NULL,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 10),PRIMARY KEY(user_id,slug));
    CREATE TABLE IF NOT EXISTS listens(user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,chapter INTEGER NOT NULL,day TEXT NOT NULL,PRIMARY KEY(user_id,slug,chapter,day));
    CREATE TABLE IF NOT EXISTS account_recovery_audit(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL CHECK(action IN ('reset-password','revoke-sessions')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS account_recovery_audit_no_update BEFORE UPDATE ON account_recovery_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS account_recovery_audit_no_delete BEFORE DELETE ON account_recovery_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
  `);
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
  const cookie=(res,token,maxAge)=>res.setHeader('Set-Cookie',COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+maxAge+(production?'; Secure':''));
  const tokenOf=req=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';
  const getUser=req=>{
    const token=tokenOf(req);
    if(!/^[a-f0-9]{64}$/.test(token))return null;
    return db.prepare('SELECT u.id,u.email FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').get(sha(token),Date.now())||null;
  };
  const requireUser=req=>{const u=getUser(req);assert(u,401,'Sign in first');return u};
  const state=id=>Object.fromEntries(db.prepare('SELECT key,value FROM user_state WHERE user_id=?').all(id).map(x=>[x.key,x.value]));
  const signIn=(res,id)=>{
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    const token=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token),id,Date.now()+30*DAY);cookie(res,token,30*86400);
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
  const comments=(slug)=>db.prepare(`SELECT c.id,c.slug,c.text AS t,c.created AS at,COALESCE(NULLIF(s.value,''),'Reader') AS n FROM comments c LEFT JOIN user_state s ON c.user_id=s.user_id AND s.key='sdabnovel-name' WHERE (? IS NULL OR c.slug=?) ORDER BY c.created DESC LIMIT 100`).all(slug,slug);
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
  let knownRemoteCatalog=null;
  const csp="default-src 'self'; script-src 'self' 'sha256-8bHTk3/GPevE8vuB6pOtmpo81fnle50Cx9pbhpQurnc=' 'sha256-Ord3S7cu4XFdiBvb0sVWvWmP3OqJLQCiicFwUloEmYo='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'";
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',csp);
    try{
      const {pathname}=new URL(req.url,'http://localhost');
      const method=req.method;
      if(!pathname.startsWith('/api/')){
        assert(['GET','HEAD'].includes(method),405,'Method not allowed');
        let decodedPath;
        try{decodedPath=decodeURIComponent(pathname);}catch{throw fail(400,'Invalid URL encoding');}
        const cleanPath=decodedPath.replace(/^\//,'').replace(/\/$/,'');
        const staticPages=new Map([['terms','terms.html'],['privacy','privacy.html'],['refund','refund.html'],['support','support.html']]);
        const path=cleanPath?(staticPages.get(cleanPath)||cleanPath):'index.html';
        assert(['index.html','app.js','api-client.mjs','styles.css','sw.js','manifest.webmanifest','demo.html','terms.html','privacy.html','refund.html','support.html'].includes(path)||/^assets\/(covers|icons|screenshots)\/[a-z0-9_.-]+$/i.test(path),404,'Not found');
        const file=safeFile(ROOT,path);assert(file,404,'Not found');
        return stream(req,res,file,'no-cache');
      }
      // The only non-browser mutation: authenticated, timestamped payment bridge webhook.
      if(pathname==='/api/payment/webhook'&&method==='POST'){
        const ip=clientIp(req);
        const raw=await rawBody(req);
        try{
          const settled=wallet.settle(raw,req.headers);
          limiter('payment-webhook-ok:'+ip,600,60000);
          return send(res,200,settled);
        }catch(err){
          if(err?.status===401)limiter('payment-webhook-bad:'+ip,60,60000);
          throw err;
        }
      }
      if(!['GET','HEAD'].includes(method))verifyOrigin(req);
      if(pathname==='/api/wallet/topups'&&method==='POST'){
        const user=requireUser(req);limiter('topup:'+user.id,6,60000);
        const {packageId,amountCents}=await body(req,1024);return send(res,201,await wallet.topup(user.id,packageId,amountCents));
      }
      const claimMatch=/^\/api\/wallet\/topups\/([a-f0-9-]{36})\/claim$/.exec(pathname);
      if(claimMatch&&method==='POST'){
        const user=requireUser(req);limiter('topup-claim:'+user.id,10,60000);
        const {transactionRef}=await body(req,2048);return send(res,200,wallet.claim(user.id,claimMatch[1],transactionRef));
      }
      if(pathname==='/api/subscription/orders'&&method==='POST'){
        const user=requireUser(req);limiter('sub-order:'+user.id,6,60000);
        const data=req.headers['content-type']?await body(req,1024):{};
        return send(res,201,await wallet.createSubscriptionOrder(user.id,{planId:data.planId}));
      }
      const subClaimMatch=/^\/api\/subscription\/orders\/([a-f0-9-]{36})\/claim$/.exec(pathname);
      if(subClaimMatch&&method==='POST'){
        const user=requireUser(req);limiter('sub-claim:'+user.id,10,60000);
        const {transactionRef}=await body(req,2048);return send(res,200,wallet.claimSubscription(user.id,subClaimMatch[1],transactionRef));
      }
      const subSandboxMatch=/^\/api\/subscription\/orders\/([a-f0-9-]{36})\/sandbox-settle$/.exec(pathname);
      if(subSandboxMatch&&method==='POST'){
        assert(wallet.mode==='sandbox'&&!production,404,'Not found');
        const user=requireUser(req);limiter('sub-sandbox:'+user.id,12,60000);
        const data=req.headers['content-type']?await body(req,1024):{};
        return send(res,200,wallet.sandboxSettleSubscription(user.id,subSandboxMatch[1],data.transactionId));
      }
      // Resolve live published catalogue for CMS-dependent catalog/pricing/remote-media operations.
      // Keep local state, comments, ratings, wallet, subscriptions, and bundled demo playback decoupled from CMS outages.
      let catalog=local.catalog,media=local.media,covers=new Map();
      const applyRemote=remote=>{
        const merged=new Map([...local.catalog].map(([slug,b])=>[slug,slug==='lantern-at-dawn'?b:{...b,chapters:[],bookPrice:null}]));
        const mergedMedia=new Map([...local.media].filter(([key])=>key.startsWith('lantern-at-dawn/')));
        for(const [slug,b] of remote.books)merged.set(slug,b);
        for(const [key,item] of remote.media)mergedMedia.set(key,item);
        return {catalog:merged,media:mergedMedia,covers:remote.covers};
      };
      const match=pathname.startsWith('/api/')?/^\/api\/(media|text|books)\/([a-z0-9-]+)(?:\/(\d+|comments|listens|rating|access))?$/.exec(pathname):null;
      const isLocalDemoSlug=match&&match[2]==='lantern-at-dawn';
      const isSocialOnly=match&&match[1]==='books'&&(match[3]==='comments'||match[3]==='rating');
      const needsStrictCms=!!cms&&(
        pathname==='/api/catalog'||
        pathname==='/api/purchases'||
        pathname.startsWith('/api/covers/')||
        (match&&!isLocalDemoSlug&&!isSocialOnly)
      );
      if(needsStrictCms){
        const remote=await cms.refresh();
        knownRemoteCatalog=remote;
        ({catalog,media,covers}=applyRemote(remote));
      }else if(cms&&(pathname==='/api/state'||pathname==='/api/wallet'||pathname==='/api/subscription'||isSocialOnly)){
        try{
          const remote=await cms.refresh();
          knownRemoteCatalog=remote;
          ({catalog,media,covers}=applyRemote(remote));
        }catch{
          if(knownRemoteCatalog)({catalog,media,covers}=applyRemote(knownRemoteCatalog));
        }
      }
      if(pathname==='/api/wallet'&&method==='GET')return send(res,200,wallet.snapshot(requireUser(req).id,[...catalog.values()]));
      if(pathname==='/api/subscription'&&method==='GET')return send(res,200,wallet.subscriptionSnapshot(getUser(req)?.id||null,[...catalog.values()]));
      const checkAccess=(book,chapter)=>{
        const item=book.chapters.find(c=>c.no===chapter);assert(item,404,'Chapter not available');
        if(item.price===0)return;
        const user=requireUser(req);assert(wallet.canAccess(user.id,book.slug,chapter),402,'Unlock this chapter with coins or a monthly pass first');
      };
      if(pathname==='/api/purchases'&&method==='POST'){
        const user=requireUser(req);limiter('purchase:'+user.id,30,60000);
        const {slug,chapter,expectedPrice}=await body(req,2048);
        assert(typeof slug==='string'&&catalog.has(slug)&&Number.isInteger(chapter)&&chapter>=0&&Number.isInteger(expectedPrice)&&expectedPrice>=0,400,'Invalid purchase');
        return send(res,200,wallet.purchase(user.id,catalog.get(slug),chapter,expectedPrice));
      }
      const coverMatch=/^\/api\/covers\/([a-z0-9-]+)$/.exec(pathname);
      if(coverMatch&&['GET','HEAD'].includes(method)){
        const asset=covers.get(coverMatch[1]);assert(asset,404,'Cover not found');
        return await cms.stream(req,res,asset,'cover');
      }
      if(pathname==='/api/health'&&method==='GET')return send(res,200,{ok:true});
      if(pathname==='/api/catalog'&&method==='GET'){
        const counts=Object.fromEntries(db.prepare('SELECT slug,COUNT(*) AS n FROM listens WHERE day=? GROUP BY slug').all(new Date().toISOString().slice(0,10)).map(x=>[x.slug,x.n]));
        const ratings=Object.fromEntries(db.prepare('SELECT slug,AVG(rating) AS average,COUNT(*) AS count FROM ratings GROUP BY slug').all().map(x=>[x.slug,x]));
        return send(res,200,{books:[...catalog.values()].map(b=>({...b,listens:counts[b.slug]||0,rating:ratings[b.slug]?.average??null,ratingCount:ratings[b.slug]?.count||0}))});
      }
      if(pathname==='/api/session'&&['GET','POST'].includes(method)){
        const user=getUser(req);return send(res,200,{user,state:user?state(user.id):{}});
      }
      if(['/api/auth/register','/api/auth/login'].includes(pathname)&&method==='POST'){
        const ip=clientIp(req);limiter('auth-ip:'+ip,30,15*60000);
        const {email:raw,password}=await body(req,8192);
        const email=typeof raw==='string'?raw.trim().toLowerCase():'';
        assert(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&typeof password==='string'&&password.length<=128&&password.length>=12,400,'Enter an email and a password of 12–128 characters');
        limiter('auth-email:'+email,10,15*60000);
        if(pathname.endsWith('register')){
          assert(!db.prepare('SELECT id FROM users WHERE email=?').get(email),409,'Account already exists. Sign in instead.');
          const salt=randomBytes(16).toString('hex'),hash=(await derive(password,salt,64)).toString('hex'),id=randomUUID();
          try{db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,email,salt,hash,Date.now())}catch(e){if(String(e.message).includes('UNIQUE'))throw fail(409,'Account already exists. Sign in instead.');throw e}
          signIn(res,id);return send(res,201,{user:{id,email}});
        }
        const user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const hash=await derive(password,user?.salt||defaultSalt,64);
        assert(user&&timingSafeEqual(hash,Buffer.from(user.hash,'hex')),401,'Incorrect email or password');
        // Rotate the current session on login.
        const old=tokenOf(req);if(old)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(old));
        signIn(res,user.id);return send(res,200,{user:{id:user.id,email:user.email}});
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
            return send(res,200,result());
          }
        }
        if(kind==='books'&&part==='listens'&&method==='POST'){
          const user=requireUser(req);limiter('listen:'+user.id,60,60000);const {chapter}=await body(req,1024);
          assert(Number.isInteger(chapter)&&media.has(slug+'/'+chapter),400,'Chapter not available');
          checkAccess(catalog.get(slug),chapter);
          db.prepare('INSERT OR IGNORE INTO listens VALUES(?,?,?,?)').run(user.id,slug,chapter,new Date().toISOString().slice(0,10));return send(res,200,{ok:true});
        }
      }
      throw fail(404,'Not found');
    }catch(e){
      if(res.headersSent)return res.destroy();
      if(!e.status)console.error(e);
      send(res,e.status||500,{error:e.status?e.message:'Internal server error'});
    }
  });
  server.requestTimeout=30000;server.headersTimeout=10000;
  const paymentPoll=wallet.mode==='payway-qr'?setInterval(()=>void wallet.pollPending().catch(()=>{}),3000):null;
  paymentPoll?.unref();
  server.on('close',()=>{clearInterval(paymentPoll);wallet.stopPolling();db.close();});
  return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4176),host=process.env.HOST||'127.0.0.1';
  const server=createApp();server.listen(port,host,()=>console.log('SdabNovel listening on http://'+host+':'+port));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
}

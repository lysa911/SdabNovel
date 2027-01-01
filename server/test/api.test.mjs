import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function listen(options){
  const server=createApp(options);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  return {server,origin,close:()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}
function client(origin){
  let cookie='';
  return {async call(path,{method='GET',data,headers={},omitOrigin=false}={}){
    const res=await fetch(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method!=='GET'&&!omitOrigin?{Origin:origin}:{}),...(data?{'Content-Type':'application/json'}:{}),...headers},body:data?JSON.stringify(data):undefined});
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
    const type=res.headers.get('content-type')||'';
    return {status:res.status,headers:res.headers,data:type.includes('application/json')?await res.json():Buffer.from(await res.arrayBuffer())};
  }};
}
const credentials={email:'reader@example.test',password:'secure-password-1234'};

test('real accounts, authorization, persistence, shared comments and media',async t=>{
  const temp=mkdtempSync(join(tmpdir(),'sdab-test-'));
  const options={dbPath:join(temp,'test.sqlite')};
  let app=await listen(options);
  t.after(async()=>{if(app.server.listening)await app.close();rmSync(temp,{recursive:true,force:true});});
  let a=client(app.origin),b=client(app.origin);
  assert.equal((await a.call('/api/health')).status,200);
  assert.equal((await a.call('/api/session')).data.user,null);
  assert.equal((await a.call('/api/state',{method:'PATCH',data:{changes:{'sdabnovel-name':'Unauthenticated'}}})).status,401);
  assert.equal((await a.call('/api/auth/register',{method:'POST',data:credentials,omitOrigin:true})).status,403);
  assert.equal((await a.call('/api/auth/register',{method:'POST',data:{...credentials,password:'weak'}})).status,400);
  const signUp=await a.call('/api/auth/register',{method:'POST',data:credentials});
  assert.equal(signUp.status,201);assert.match(signUp.headers.get('set-cookie'),/HttpOnly/);assert.match(signUp.headers.get('set-cookie'),/SameSite=Lax/);assert.match(signUp.headers.get('set-cookie'),/Max-Age=2592000/);
  assert.equal((await a.call('/api/session')).headers.get('cache-control'),'no-store');
  assert.equal((await b.call('/api/auth/register',{method:'POST',data:credentials})).status,409);
  assert.equal((await b.call('/api/auth/login',{method:'POST',data:{...credentials,password:'wrong-password-123'}})).status,401);
  assert.equal((await a.call('/api/state',{method:'PATCH',data:{changes:{'sdabnovel-name':'Lina','sdabnovel-saved':'["lantern-at-dawn"]','sdabnovel-progress':JSON.stringify({'lantern-at-dawn':{pos:8,ch:1,speed:1,updated:Date.now()}})}}})).status,200);
  assert.equal((await a.call('/api/state',{method:'PATCH',data:{changes:{'sdabnovel-name':'Bad','sdabnovel-avatar':'javascript:alert(1)'}}})).status,400);
  assert.equal((await a.call('/api/session')).data.state['sdabnovel-name'],'Lina');
  assert.equal((await a.call('/api/state',{method:'PATCH',data:{changes:{unknown:'x'}}})).status,400);
  const bcreds={email:'other@example.test',password:'second-password-1234'};
  assert.equal((await b.call('/api/auth/register',{method:'POST',data:bcreds})).status,201);
  assert.deepEqual((await b.call('/api/session')).data.state,{});
  const comment=await a.call('/api/books/lantern-at-dawn/comments',{method:'POST',data:{text:'Great <chapter>!'}});
  assert.equal(comment.status,201);assert.equal(comment.data.comments[0].n,'Lina');
  const shared=await b.call('/api/books/lantern-at-dawn/comments');
  assert.equal(shared.data.comments[0].t,'Great <chapter>!');
  assert.equal((await b.call('/api/community')).data.comments.length,1);
  assert.equal((await a.call('/api/books/nonexistent/comments')).status,404);
  assert.equal((await a.call('/api/books/lantern-at-dawn/comments',{method:'POST',data:{text:'x'.repeat(241)}})).status,400);
  assert.equal((await a.call('/api/books/lantern-at-dawn/rating',{method:'PUT',data:{rating:11}})).status,400);
  assert.equal((await a.call('/api/books/lantern-at-dawn/rating',{method:'PUT',data:{rating:8}})).status,200);
  assert.equal((await b.call('/api/books/lantern-at-dawn/rating',{method:'PUT',data:{rating:10}})).data.average,9);
  assert.equal((await a.call('/api/books/lantern-at-dawn/rating')).data.mine,8);
  const catalog=await a.call('/api/catalog');
  const sample=catalog.data.books.find(b=>b.slug==='lantern-at-dawn');
  assert.equal(sample.chapters.length,2);
  assert.equal(sample.listens,0);assert.equal(sample.rating,9);assert.equal(sample.ratingCount,2);
  assert.equal(catalog.data.books.find(b=>b.slug==='renegade-immortal').chapters.length,0);
  const media=await a.call(sample.chapters[0].audioUrl,{headers:{Range:'bytes=0-99'}});
  assert.equal(media.status,206);assert.equal(media.data.length,100);assert.match(media.headers.get('content-range'),/^bytes 0-99\//);
  assert.equal((await a.call(sample.chapters[0].audioUrl,{headers:{Range:'bytes=999999999-'}})).status,416);
  assert.equal((await a.call('/api/text/lantern-at-dawn/1')).status,200);
  assert.equal((await a.call('/api/media/renegade-immortal/1')).status,404);
  for(let i=0;i<2;i++)assert.equal((await a.call('/api/books/lantern-at-dawn/listens',{method:'POST',data:{chapter:1}})).status,200);
  assert.equal((await a.call('/api/catalog')).data.books.find(b=>b.slug==='lantern-at-dawn').listens,1);
  assert.equal((await a.call('/api/auth/logout',{method:'POST',data:{}})).status,200);
  assert.equal((await a.call('/api/session')).data.user,null);
  assert.equal((await a.call('/server/index.mjs')).status,404);
  assert.equal((await a.call('/.env')).status,404);
  await app.close();app=await listen(options);
  a=client(app.origin);
  assert.equal((await a.call('/api/auth/login',{method:'POST',data:credentials})).status,200);
  assert.equal((await a.call('/api/session')).data.state['sdabnovel-saved'],'["lantern-at-dawn"]');
  assert.equal((await a.call('/api/community')).data.comments.length,1);
  assert.equal((await a.call('/api/state',{method:'PATCH',data:{changes:{'sdabnovel-saved':null}}})).status,200);
  assert.equal((await a.call('/api/session')).data.state['sdabnovel-saved'],undefined);
});
test('remember me: unchecked keeps a browser-session cookie',async t=>{
  const temp=mkdtempSync(join(tmpdir(),'sdab-remember-'));
  const app=await listen({dbPath:join(temp,'test.sqlite')});
  t.after(async()=>{if(app.server.listening)await app.close();rmSync(temp,{recursive:true,force:true});});
  const c=client(app.origin),creds={email:'session@example.test',password:'session-password-123'};
  const reg=await c.call('/api/auth/register',{method:'POST',data:{...creds,remember:false}});
  assert.equal(reg.status,201);
  const regCookie=reg.headers.get('set-cookie');
  assert.match(regCookie,/HttpOnly/);assert.match(regCookie,/SameSite=Lax/);assert.doesNotMatch(regCookie,/Max-Age=/);
  assert.equal((await c.call('/api/session')).data.user.email,creds.email);
  const login=await c.call('/api/auth/login',{method:'POST',data:{...creds,remember:false}});
  assert.equal(login.status,200);
  const loginCookie=login.headers.get('set-cookie');
  assert.match(loginCookie,/HttpOnly/);assert.doesNotMatch(loginCookie,/Max-Age=/);
  const persistent=await c.call('/api/auth/login',{method:'POST',data:creds});
  assert.equal(persistent.status,200);assert.match(persistent.headers.get('set-cookie'),/Max-Age=2592000/);
});
test('production requires HTTPS origin',()=>assert.throws(()=>createApp({production:true,origin:'http://example.test',dbPath:':memory:'}),/HTTPS/));
test('frontend shell and module served, server implementation not exposed',async t=>{
  const app=await listen({dbPath:':memory:'});
  t.after(()=>app.close());
  const c=client(app.origin);
  for(const path of ['/','/app.js','/api-client.mjs','/styles.css','/sw.js','/assets/covers/lantern-at-dawn.webp'])assert.equal((await c.call(path)).status,200,path);
});


test('coin wallet UI is removed while the original logo asset and sign-in branding remain',async t=>{
  const app=await listen({dbPath:':memory:'});t.after(()=>app.close());
  const c=client(app.origin);
  const html=(await c.call('/')).data.toString();
  assert.equal(html.includes('id="profilePassBtn"'),true);
  for(const id of ['heroWalletOpen','walletOpen','walletSheet','profileWallet','heroCoins','headerCoins','profileCoins']){
    assert.equal(html.includes('id="'+id+'"'),false,id);
  }
  assert.equal(html.includes('wallet-coin'),false);
  const logo=await c.call('/assets/icons/sdab-mark.svg');
  assert.equal(logo.status,200);assert.match(logo.headers.get('content-type'),/image\/svg\+xml/);
  const css=(await c.call('/styles.css')).data.toString();
  assert.match(css,/mask:\s*url\("assets\/icons\/sdab-mark\.svg"\)/);
  assert.equal(css.includes('wallet-coin'),false);
  assert.equal(css.includes('pass-lock-coin'),false);
  const js=(await c.call('/app.js')).data.toString();
  assert.equal(js.includes('heroCoins'),false);
  assert.equal(js.includes('/api/wallet'),false);
  assert.equal(js.includes('/api/purchases'),false);
  assert.equal(/coin/i.test(js),false);
  const sw=(await c.call('/sw.js')).data.toString();
  assert.match(sw,/assets\/icons\/sdab-mark\.svg/);
  assert.match(sw,/sdabnovel-v312/);
});

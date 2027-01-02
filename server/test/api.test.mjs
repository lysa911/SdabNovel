import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../index.mjs';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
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
test('sign-up names are validated, stored and returned; google status defaults off',async t=>{
  const app=await listen({dbPath:':memory:'});
  t.after(()=>app.close());
  const c=client(app.origin);
  const guest=await c.call('/api/session');
  assert.equal(guest.data.google,false);
  assert.equal(guest.data.user,null);
  const named={email:'named@example.test',password:'named-password-12345',firstName:'  Lina  ',lastName:' Sok '};
  const created=await c.call('/api/auth/register',{method:'POST',data:named});
  assert.equal(created.status,201);
  assert.deepEqual(created.data.user,{id:created.data.user.id,email:named.email,firstName:'Lina',lastName:'Sok'});
  const session=await c.call('/api/session');
  assert.equal(session.data.user.firstName,'Lina');
  assert.equal(session.data.user.lastName,'Sok');
  const login=await client(app.origin).call('/api/auth/login',{method:'POST',data:{email:named.email,password:named.password}});
  assert.equal(login.status,200);
  assert.equal(login.data.user.firstName,'Lina');
  assert.equal(login.data.user.lastName,'Sok');
  assert.equal((await client(app.origin).call('/api/auth/register',{method:'POST',data:{...named,email:'long@example.test',firstName:'x'.repeat(81)}})).status,400);
  assert.equal((await client(app.origin).call('/api/auth/register',{method:'POST',data:{...named,email:'bad@example.test',firstName:42}})).status,400);
  const legacy=await client(app.origin).call('/api/auth/register',{method:'POST',data:{email:'legacy@example.test',password:'legacy-password-12345'}});
  assert.equal(legacy.status,201);
  assert.equal(legacy.data.user.firstName,null);
  assert.equal(legacy.data.user.lastName,null);
});
function cookieJar(res){
  const raw=typeof res.headers.getSetCookie==='function'?res.headers.getSetCookie():[res.headers.get('set-cookie')||''];
  return raw.filter(Boolean);
}
async function googleStart(origin,{next='/',remember=true}={}){
  const url=origin+'/api/auth/google/start?next='+encodeURIComponent(next)+(remember?'':'&remember=0');
  const res=await fetch(url,{redirect:'manual'});
  const cookies=cookieJar(res);
  const location=res.headers.get('location')||'';
  const stateCookie=(cookies.find(c=>c.startsWith('sdab_oauth_state='))||'').split(';')[0];
  let state='';
  try{ state=location?new URL(location,origin).searchParams.get('state')||'':''; }catch{}
  return {res,cookies,location,stateCookie,state};
}
async function googleCallback(origin,{state,cookie,code='test-code',error}={}){
  const params=new URLSearchParams();
  if(code)params.set('code',code);
  if(state)params.set('state',state);
  if(error)params.set('error',error);
  const res=await fetch(origin+'/api/auth/google/callback?'+params.toString(),{redirect:'manual',headers:cookie?{Cookie:cookie}:{}});
  return {res,cookies:cookieJar(res),location:res.headers.get('location')||''};
}
test('google oauth unconfigured explains the state and sanitizes next',async t=>{
  const app=await listen({dbPath:':memory:'});
  t.after(()=>app.close());
  const start=await googleStart(app.origin,{next:'/?view=profile'});
  assert.equal(start.res.status,302);
  assert.equal(start.location,'/?view=profile&auth=google&authError=not_configured');
  const hostile=await googleStart(app.origin,{next:'//evil.example/steal'});
  assert.equal(hostile.res.status,302);
  assert.equal(hostile.location,'/?auth=google&authError=not_configured');
  assert.equal(hostile.location.includes('evil.example'),false);
  const callback=await googleCallback(app.origin,{state:'abc',cookie:'sdab_oauth_state=x',code:'c'});
  assert.equal(callback.res.status,302);
  assert.equal(callback.location,'/?auth=google&authError=not_configured');
});
test('google oauth configured flow validates state/PKCE, links accounts and handles failures',async t=>{
  const calls=[];
  let profile={sub:'google-sub-1',email:'Google.Reader@Example.Test',email_verified:true,given_name:'Google',family_name:'Reader'};
  let tokenResponse={ok:true,json:async()=>({access_token:'mock-access-token'})};
  const googleFetch=async(url,options={})=>{
    calls.push({url:String(url),options});
    if(String(url).includes('/token'))return tokenResponse;
    if(String(url).includes('/userinfo'))return {ok:true,json:async()=>profile};
    throw Error('Unexpected Google endpoint '+url);
  };
  const app=await listen({dbPath:':memory:',googleOptions:{
    clientId:'google-client-id',clientSecret:'google-client-secret',
    authEndpoint:'https://accounts.google.test/o/oauth2/v2/auth',
    tokenEndpoint:'https://oauth2.googleapis.test/token',
    userinfoEndpoint:'https://openidconnect.google.test/v1/userinfo',
    fetch:googleFetch
  }});
  t.after(()=>app.close());
  const guest=await client(app.origin).call('/api/session');
  assert.equal(guest.data.google,true);
  // Start: redirects to Google with PKCE + state and an HttpOnly state cookie.
  const start=await googleStart(app.origin,{next:'/?view=profile',remember:false});
  assert.equal(start.res.status,302);
  const authUrl=new URL(start.location);
  assert.equal(authUrl.origin+authUrl.pathname,'https://accounts.google.test/o/oauth2/v2/auth');
  assert.equal(authUrl.searchParams.get('client_id'),'google-client-id');
  assert.equal(authUrl.searchParams.get('response_type'),'code');
  assert.equal(authUrl.searchParams.get('scope'),'openid email profile');
  assert.equal(authUrl.searchParams.get('code_challenge_method'),'S256');
  assert.equal(authUrl.searchParams.get('redirect_uri'),app.origin+'/api/auth/google/callback');
  assert.match(authUrl.searchParams.get('state'),/^[A-Za-z0-9_-]{20,}$/);
  assert.match(start.cookies.find(c=>c.startsWith('sdab_oauth_state=')),/HttpOnly/);
  assert.match(start.cookies.find(c=>c.startsWith('sdab_oauth_state=')),/Max-Age=600/);
  // State mismatch is rejected before any token exchange.
  const beforeCalls=calls.length;
  const mismatch=await googleCallback(app.origin,{state:'wrong-state',cookie:start.stateCookie,code:'c'});
  assert.equal(mismatch.res.status,302);
  assert.equal(mismatch.location,'/?view=profile&auth=google&authError=invalid_state');
  assert.equal(calls.length,beforeCalls);
  assert.ok(mismatch.cookies.some(c=>c.startsWith('sdab_oauth_state=;')&&/Max-Age=0/.test(c)),'state cookie cleared');
  assert.equal(mismatch.cookies.some(c=>c.startsWith('sdab_session=')),false);
  // Access denied from Google.
  const denied=await googleCallback(app.origin,{state:start.state,cookie:start.stateCookie,error:'access_denied'});
  assert.equal(denied.location,'/?view=profile&auth=google&authError=access_denied');
  // Valid callback creates a session and account with names.
  const ok=await googleCallback(app.origin,{state:start.state,cookie:start.stateCookie,code:'auth-code'});
  assert.equal(ok.res.status,302);
  assert.equal(ok.location,'/?view=profile');
  const sessionCookie=(ok.cookies.find(c=>c.startsWith('sdab_session='))||'').split(';')[0];
  assert.ok(sessionCookie,'session cookie set');
  const sessionSetCookie=ok.cookies.find(c=>c.startsWith('sdab_session='))||'';
  assert.match(sessionSetCookie,/HttpOnly/);
  assert.match(sessionSetCookie,/SameSite=Lax/);
  assert.doesNotMatch(sessionSetCookie,/Max-Age=/,'remember=0 keeps browser-session cookie');
  assert.ok(ok.cookies.some(c=>c.startsWith('sdab_oauth_state=;')&&/Max-Age=0/.test(c)));
  const tokenCall=calls.find(c=>c.url.includes('/token'));
  assert.ok(tokenCall,'token endpoint called');
  const tokenBody=new URLSearchParams(tokenCall.options.body);
  assert.equal(tokenBody.get('code'),'auth-code');
  assert.equal(tokenBody.get('client_id'),'google-client-id');
  assert.equal(tokenBody.get('client_secret'),'google-client-secret');
  assert.equal(tokenBody.get('grant_type'),'authorization_code');
  assert.equal(tokenBody.get('redirect_uri'),app.origin+'/api/auth/google/callback');
  assert.equal(createHash('sha256').update(tokenBody.get('code_verifier')).digest('base64url'),authUrl.searchParams.get('code_challenge'));
  const userCall=calls.find(c=>c.url.includes('/userinfo'));
  assert.equal(userCall.options.headers.Authorization,'Bearer mock-access-token');
  const sess=await fetch(app.origin+'/api/session',{headers:{Cookie:sessionCookie}}).then(r=>r.json());
  assert.equal(sess.user.email,'google.reader@example.test');
  assert.equal(sess.user.firstName,'Google');
  assert.equal(sess.user.lastName,'Reader');
  const firstUserId=sess.user.id;
  // Same Google subject signs into the same account.
  const again=await googleStart(app.origin,{next:'/'});
  const againRes=await googleCallback(app.origin,{state:again.state,cookie:again.stateCookie,code:'auth-code-2'});
  const againSession=(againRes.cookies.find(c=>c.startsWith('sdab_session='))||'').split(';')[0];
  const sessAgain=await fetch(app.origin+'/api/session',{headers:{Cookie:againSession}}).then(r=>r.json());
  assert.equal(sessAgain.user.id,firstUserId);
  // Existing password account is linked by verified email without duplicating users.
  const c=client(app.origin);
  const register=await c.call('/api/auth/register',{method:'POST',data:{email:'link@example.test',password:'link-password-12345',firstName:'Existing'}});
  assert.equal(register.status,201);
  const linkId=register.data.user.id;
  profile={sub:'google-sub-link',email:'link@example.test',email_verified:true,given_name:'Linked',family_name:'Family'};
  const linkStart=await googleStart(app.origin,{next:'/'});
  const linkRes=await googleCallback(app.origin,{state:linkStart.state,cookie:linkStart.stateCookie,code:'link-code'});
  assert.equal(linkRes.location,'/');
  const linkSession=(linkRes.cookies.find(c=>c.startsWith('sdab_session='))||'').split(';')[0];
  const linked=await fetch(app.origin+'/api/session',{headers:{Cookie:linkSession}}).then(r=>r.json());
  assert.equal(linked.user.id,linkId);
  assert.equal(linked.user.firstName,'Existing','existing profile name preserved');
  assert.equal(linked.user.lastName,'Family','missing profile name filled from Google');
  // Unverified Google email is rejected and creates no session.
  profile={sub:'google-sub-unverified',email:'unverified@example.test',email_verified:false};
  const badStart=await googleStart(app.origin,{next:'/'});
  const badRes=await googleCallback(app.origin,{state:badStart.state,cookie:badStart.stateCookie,code:'bad-code'});
  assert.equal(badRes.location,'/?auth=google&authError=email_unverified');
  assert.equal(badRes.cookies.some(c=>c.startsWith('sdab_session=')),false);
  // Hostile next values never leave the origin.
  profile={sub:'google-sub-evil',email:'evil@example.test',email_verified:true,given_name:'Safe',family_name:'Redirect'};
  const evilStart=await googleStart(app.origin,{next:'//evil.example/path'});
  const evilRes=await googleCallback(app.origin,{state:evilStart.state,cookie:evilStart.stateCookie,code:'evil-code'});
  assert.equal(evilRes.location,'/');
  // Upstream failure returns a safe error redirect.
  tokenResponse={ok:false,json:async()=>({error:'invalid_grant'})};
  const failStart=await googleStart(app.origin,{next:'/'});
  const failRes=await googleCallback(app.origin,{state:failStart.state,cookie:failStart.stateCookie,code:'fail-code'});
  assert.equal(failRes.location,'/?auth=google&authError=oauth_failed');
});
test('google oauth network failure reports unavailable',async t=>{
  const app=await listen({dbPath:':memory:',googleOptions:{
    clientId:'google-client-id',clientSecret:'google-client-secret',
    authEndpoint:'https://accounts.google.test/o/oauth2/v2/auth',
    tokenEndpoint:'https://oauth2.googleapis.test/token',
    fetch:async()=>{throw new Error('offline');}
  }});
  t.after(()=>app.close());
  const start=await googleStart(app.origin,{next:'/'});
  const res=await googleCallback(app.origin,{state:start.state,cookie:start.stateCookie,code:'c'});
  assert.equal(res.location,'/?auth=google&authError=unavailable');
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
  assert.match(sw,/sdabnovel-v315/);
  assert.ok(html.includes('id="authSheet"')&&html.includes('id="signupSheet"'),'distinct sign-in and sign-up dialogs exist');
  for(const id of ['authSheetGoogle','signupSheetGoogle','signinGoogle'])assert.ok(html.includes('id="'+id+'"'),id+' Google option exists');
});
test('loading performance: readiness, compression, ETag/304 and cache policies',async t=>{
  const app=await listen({dbPath:':memory:'});t.after(()=>app.close());
  const c=client(app.origin);
  const ready=await c.call('/api/ready');
  assert.equal(ready.status,200);assert.equal(ready.data.ok,true);
  assert.equal(ready.data.checks.db,'ok');assert.equal(ready.data.checks.cms.configured,false);
  assert.equal((await c.call('/api/health')).headers.get('cache-control'),'no-store');
  const catalog=await c.call('/api/catalog',{headers:{'Accept-Encoding':'gzip'}});
  assert.equal(catalog.status,200);assert.equal(catalog.headers.get('content-encoding'),'gzip');
  assert.equal(catalog.headers.get('cache-control'),'public, max-age=0, must-revalidate');
  assert.match(catalog.headers.get('vary')||'',/Accept-Encoding/i);
  const catTag=catalog.headers.get('etag');assert.ok(catTag);
  assert.ok(Array.isArray(catalog.data.books)&&catalog.data.books.length>0);
  const catNotModified=await c.call('/api/catalog',{headers:{'If-None-Match':catTag}});
  assert.equal(catNotModified.status,304);assert.equal(catNotModified.headers.get('etag'),catTag);
  assert.equal((await c.call('/api/session')).headers.get('cache-control'),'no-store');
  assert.equal((await c.call('/api/subscription')).headers.get('cache-control'),'no-store');
  const css=await c.call('/styles.css',{headers:{'Accept-Encoding':'gzip'}});
  assert.equal(css.status,200);assert.equal(css.headers.get('content-encoding'),'gzip');
  assert.equal(css.headers.get('cache-control'),'no-cache');assert.match(css.headers.get('vary')||'',/Accept-Encoding/i);
  const cssTag=css.headers.get('etag');assert.ok(cssTag);
  assert.equal((await c.call('/styles.css',{headers:{'If-None-Match':cssTag}})).status,304);
  const appJsBr=await c.call('/app.js',{headers:{'Accept-Encoding':'br'}});
  assert.equal(appJsBr.status,200);assert.equal(appJsBr.headers.get('content-encoding'),'br');
  const cover=await c.call('/assets/covers/lantern-at-dawn.webp');
  assert.equal(cover.status,200);assert.match(cover.headers.get('cache-control')||'',/public, max-age=86400/);
  assert.ok(cover.headers.get('etag'));
  const font=await c.call('/assets/fonts/noto-sans-khmer-khmer-variable.woff2');
  assert.equal(font.status,200);assert.match(font.headers.get('cache-control')||'',/public, max-age=604800/);
  const locale=await c.call('/i18n/locales/en.json',{headers:{'Accept-Encoding':'gzip'}});
  assert.equal(locale.status,200);assert.equal(locale.headers.get('content-encoding'),'gzip');
  assert.match(locale.headers.get('cache-control')||'',/public, max-age=300/);
  const media=await c.call('/api/media/lantern-at-dawn/1',{headers:{Range:'bytes=0-1023'}});
  assert.equal(media.status,206);assert.equal(media.data.length,1024);assert.equal(media.headers.get('cache-control'),'no-store');
  const en=JSON.parse(readFileSync(new URL('../../i18n/locales/en.json',import.meta.url),'utf8'));
  const km=JSON.parse(readFileSync(new URL('../../i18n/locales/km.json',import.meta.url),'utf8'));
  for(const key of ['errors.unableLoadBooks','errors.connectionUnavailable','player.audioBuffering','pass.unableToVerifyMembership','errors.retry']){
    assert.ok(en[key],'en '+key);assert.ok(km[key],'km '+key);
  }
});

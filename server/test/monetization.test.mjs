import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createWallet } from '../wallet.mjs';
import { createApp } from '../index.mjs';
import { mkdtempSync,rmSync,copyFileSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { provision } from '../../scripts/setup-directus.mjs';
import { planImport } from '../../scripts/import-novel.mjs';

async function start(server){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  return {server,url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(r=>server.close(r))};
}
function client(url){
  let cookie='';
  return async(path,{method='GET',data,headers={}}={})=>{
    const r=await fetch(url+path,{method,headers:{Origin:url,...(cookie?{Cookie:cookie}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:data===undefined?undefined:JSON.stringify(data)});
    if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
    const json=r.headers.get('content-type')?.includes('application/json');
    const body=method==='HEAD'?null:json?await r.json():Buffer.from(await r.arrayBuffer());
    return {status:r.status,body,headers:r.headers};
  };
}
const uid='11111111-1111-4111-8111-111111111111',cover='22222222-2222-4222-8222-222222222222';
const secret='test-secret-with-at-least-thirty-two-characters';
const payToken='test-bridge-token';
const chapter=(number,price=60)=>({id:number,novel:1,number,title:'Chapter '+number,duration:20,price,audio:uid,has_text:true,status:'published'});
const novel={id:1,slug:'premium-novel',title:'Premium <novel>',author:'Original author',description:'A test novel.',tags:['Adventure'],color:'#685443',book_price:100,cover,status:'published'};

test('end-to-end CMS, wallet settlement, chapter/bundle access, range, restart, unpublish',async t=>{
  let novels=[novel,{...novel,id:2,slug:'draft-novel',status:'draft'}],chapters=[chapter(1,0),chapter(2),chapter(3),{...chapter(4),status:'draft'}];
  const bytes=Buffer.from('0123456789');
  let cmsAvailable=true;let checkoutCount=0;
  const upstream=await start(createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');
    if(u.pathname==='/checkout'){
      assert.equal(req.headers.authorization,'Bearer '+payToken);
      const chunks=[];for await(const c of req)chunks.push(c);
      const order=JSON.parse(Buffer.concat(chunks));assert.equal(order.currency,'USD');assert.equal(order.amountCents,100);assert.equal(req.headers['idempotency-key'],order.orderId);checkoutCount++;
      res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({checkoutUrl:'https://payments.example.test/'+order.orderId}));
    }
    if(!cmsAvailable){res.writeHead(503);return res.end();}
    if(req.headers.authorization!=='Bearer cms-test-token'){res.writeHead(403);return res.end();}
    if(u.pathname==='/assets/'+uid){res.writeHead(req.headers.range?206:200,{'Content-Type':'audio/mpeg','Content-Length':req.headers.range?3:bytes.length,...(req.headers.range?{'Content-Range':'bytes 0-2/10'}:{})});return res.end(req.method==='HEAD'?undefined:req.headers.range?bytes.subarray(0,3):bytes);}
    if(u.pathname==='/assets/'+cover){res.writeHead(200,{'Content-Type':'image/png'});return res.end('cover');}
    res.setHeader('Content-Type','application/json');
    const rows=u.pathname==='/items/sdab_novels'?novels:u.pathname==='/items/sdab_chapters'?chapters:u.pathname.startsWith('/items/sdab_chapters/')?{status:'published',transcript:'Original licensed text'}:null;
    res.end(JSON.stringify({data:rows}));
  }));
  const tmp=mkdtempSync(join(tmpdir(),'sdab-wallet-'));
  const options={dbPath:join(tmp,'app.sqlite'),cmsOptions:{url:upstream.url,token:'cms-test-token',ttl:0},paymentOptions:{secret,bridgeUrl:upstream.url+'/checkout',bridgeToken:payToken}};
  let app=await start(createApp(options));
  t.after(async()=>{if(app.server.listening)await app.close();await upstream.close();rmSync(tmp,{recursive:true,force:true});});
  let a=client(app.url),b=client(app.url),guest=client(app.url);
  const register=(c,email)=>c('/api/auth/register',{method:'POST',data:{email,password:'strong-password-12345'}});
  await register(a,'a@example.test');await register(b,'b@example.test');
  let result=await guest('/api/catalog');
  let book=result.body.books.find(x=>x.slug===novel.slug);
  assert.equal(book.chapters.length,3);assert.equal(book.chapters[1].price,60);assert.equal(book.coverUrl,'/api/covers/premium-novel');assert(!JSON.stringify(result.body).includes(uid));assert(!result.body.books.some(x=>x.slug==='draft-novel'));
  assert.equal((await guest(book.coverUrl)).status,200);
  assert.equal((await guest('/api/media/premium-novel/1')).status,200);
  assert.equal((await guest('/api/media/premium-novel/2')).status,401);
  assert.equal((await a('/api/media/premium-novel/2',{method:'HEAD'})).status,402);
  assert.equal((await a('/api/media/premium-novel/2',{headers:{Range:'bytes=0-2'}})).status,402);
  assert.equal((await a('/api/text/premium-novel/2')).status,402);
  assert.equal((await a('/api/books/premium-novel/listens',{method:'POST',data:{chapter:2}})).status,402);
  assert.equal((await guest('/api/wallet')).status,401);
  assert.equal((await a('/api/wallet')).body.balance,0);
  const buy=(c,chapter,expectedPrice)=>c('/api/purchases',{method:'POST',data:{slug:novel.slug,chapter,expectedPrice}});
  assert.equal((await buy(a,2,60)).status,402);
  assert.equal((await buy(a,2,0)).status,409);
  const topup=await a('/api/wallet/topups',{method:'POST',data:{packageId:'starter',coins:99999,amountCents:1}});
  assert.equal(topup.status,201);assert.equal(checkoutCount,1);assert.equal((await a('/api/wallet')).body.balance,0);
  const event={orderId:topup.body.orderId,transactionId:'provider-txn-1',status:'settled',currency:'USD',amountCents:100};
  const stamp=String(Math.floor(Date.now()/1000));
  const settle=(data,sign=true,ts=stamp)=>guest('/api/payment/webhook',{method:'POST',data,headers:{'x-payment-timestamp':ts,'x-payment-signature':sign?createHmac('sha256',secret).update(ts+'.'+JSON.stringify(data)).digest('hex'):'0'.repeat(64)}});
  assert.equal((await settle(event,false)).status,401);
  assert.equal((await settle(event,true,String(Number(stamp)-1000))).status,401);
  assert.equal((await settle({...event,amountCents:99})).status,409);
  assert.equal((await settle({...event,status:'pending'})).status,400);
  assert.equal((await settle(event)).status,200);
  assert.equal((await settle(event)).body.duplicate,true);
  assert.equal((await a('/api/wallet')).body.balance,100);
  assert.equal((await b('/api/wallet')).body.balance,0);
  assert.equal((await a('/api/wallet')).body.transactions.length,1);
  const attempts=await Promise.all([buy(a,2,60),buy(a,2,60),buy(a,3,60)]);
  assert.equal(attempts.filter(x=>x.status===402).length,1);
  assert.equal((await a('/api/wallet')).body.balance,40);
  const access=(await a('/api/books/premium-novel/access')).body;
  const unlocked=access.chapters.find(c=>c.no>1&&c.unlocked).no;
  const stream=await a('/api/media/premium-novel/'+unlocked,{headers:{Range:'bytes=0-2'}});
  assert.equal(stream.status,206);assert.equal(stream.body.toString(),'012');assert.match(stream.headers.get('cache-control'),/no-store/);
  assert.equal((await a('/api/text/premium-novel/'+unlocked)).body.text,'Original licensed text');
  assert.equal((await b('/api/media/premium-novel/'+unlocked)).status,402);
  const next=await a('/api/wallet/topups',{method:'POST',data:{packageId:'starter'}});
  assert.equal((await settle({...event,orderId:next.body.orderId})).status,409);
  assert.equal((await settle({...event,orderId:next.body.orderId,transactionId:'provider-txn-2'})).status,200);
  assert.equal((await buy(a,0,100)).body.balance,40);
  assert.equal((await buy(a,0,100)).body.alreadyOwned,true);
  chapters=[...chapters.filter(c=>c.number!==4),chapter(4)];
  assert.equal((await a('/api/media/premium-novel/4')).status,200);
  assert.equal((await b('/api/media/premium-novel/4')).status,402);
  await app.close();app=await start(createApp(options));a=client(app.url);
  assert.equal((await a('/api/auth/login',{method:'POST',data:{email:'a@example.test',password:'strong-password-12345'}})).status,200);
  assert.equal((await a('/api/wallet')).body.balance,40);
  assert.equal((await a('/api/media/premium-novel/4')).status,200);
  cmsAvailable=false;assert.equal((await a('/api/media/premium-novel/4')).status,503);
  cmsAvailable=true;novels=[];
  assert.equal((await a('/api/media/premium-novel/4')).status,404);
});
test('payment-disabled default never creates an order or credits wallet',async t=>{
  const app=await start(createApp({dbPath:':memory:',cmsOptions:{url:'',token:''},paymentOptions:{secret:'',bridgeUrl:'',bridgeToken:''}}));
  t.after(()=>app.close());const c=client(app.url);
  await c('/api/auth/register',{method:'POST',data:{email:'reader@example.test',password:'long-password-123'}});
  assert.equal((await c('/api/wallet')).body.paymentsEnabled,false);
  assert.equal((await c('/api/wallet/topups',{method:'POST',data:{packageId:'starter'}})).status,503);
  assert.equal((await c('/api/payment/webhook',{method:'POST',data:{status:'settled'}})).status,503);
  assert.equal((await c('/api/wallet')).body.balance,0);
  assert.deepEqual((await c('/api/wallet')).body.orders,[]);
});
test('Directus schema provisioner is additive and repeatable (mock API)',async()=>{
  const collections=[],relations=[];
  const mock=async(path,opts)=>{
    if(path==='/collections'&&!opts)return collections;
    if(path==='/collections'){collections.push(opts.data);return opts.data;}
    if(path.startsWith('/fields/'))return collections.find(c=>c.collection===path.split('/').at(-1)).fields;
    if(path==='/relations'&&!opts)return relations;
    if(path==='/relations'){relations.push(opts.data);return opts.data;}
    throw Error(path);
  };
  await provision(mock);await provision(mock);
  assert.equal(collections.length,2);assert.equal(relations.length,3);
  assert(collections[1].fields.some(f=>f.field==='audio'&&f.meta.interface==='file'));
});

test('bulk importer orders actual audio, probes duration and detects duplicates',async()=>{
  const tmp=mkdtempSync(join(tmpdir(),'sdab-import-'));
  try{
    const sample=new URL('../demo-media/chapter-1.mp3',import.meta.url);
    copyFileSync(sample,join(tmp,'002 - second.mp3'));copyFileSync(sample,join(tmp,'001 - first.mp3'));
    writeFileSync(join(tmp,'001 - first.txt'),'Original transcript');
    const rows=await planImport(tmp);assert.deepEqual(rows.map(r=>r.number),[1,2]);assert(rows[0].duration>0);assert.equal(rows[0].transcript,'Original transcript');
    copyFileSync(sample,join(tmp,'1 - duplicate.mp3'));await assert.rejects(planImport(tmp),/duplicate/);
  }finally{rmSync(tmp,{recursive:true,force:true});}
});


test('reusable ABA link: exact rate, authenticated claims, operator review, duplicate rejection and audit',async t=>{
  const tmp=mkdtempSync(join(tmpdir(),'sdab-payway-'));
  const dbPath=join(tmp,'app.sqlite');
  const link='https://link.payway.com.kh/ABAPAYTESTONLY';
  const app=await start(createApp({dbPath,cmsOptions:{url:'',token:''},paymentOptions:{secret:'',bridgeUrl:'',bridgeToken:'',paywayLink:link,manualEnabled:true}}));
  t.after(async()=>{await app.close();rmSync(tmp,{recursive:true,force:true});});
  const a=client(app.url),b=client(app.url),guest=client(app.url);
  for(const [c,email] of [[a,'a@example.test'],[b,'b@example.test']])assert.equal((await c('/api/auth/register',{method:'POST',data:{email,password:'strong-password-12345'}})).status,201);
  const wallet=(await a('/api/wallet')).body;
  assert.equal(wallet.paymentMode,'payway-manual');
  assert.deepEqual(wallet.packages.map(p=>[p.coins,p.amountCents]),[[100,100],[500,500],[1000,1000]]);
  const order=(await a('/api/wallet/topups',{method:'POST',data:{packageId:'reader',coins:999999,amountCents:1}})).body;
  const other=(await b('/api/wallet/topups',{method:'POST',data:{packageId:'reader'}})).body;
  assert.equal(order.checkoutUrl,link);assert.equal(order.amountCents,500);assert.equal(order.coins,500);
  assert.equal((await a('/api/wallet')).body.balance,0);
  const claim=(c,id,txn)=>c('/api/wallet/topups/'+id+'/claim',{method:'POST',data:{transactionRef:txn,amountCents:999999,status:'paid'}});
  assert.equal((await claim(guest,order.orderId,'ABC123')).status,401);
  assert.equal((await claim(b,order.orderId,'ABC123')).status,404);
  assert.equal((await claim(a,order.orderId,'<invalid>')).status,400);
  assert.equal((await claim(a,order.orderId,'abc123')).status,200);
  assert.equal((await claim(a,order.orderId,'ABC123')).status,200);
  assert.equal((await claim(a,order.orderId,'OTHER123')).status,409);
  assert.equal((await claim(b,other.orderId,'ABC123')).status,200);
  assert.equal((await a('/api/wallet')).body.balance,0);
  assert.equal((await a('/api/wallet')).body.orders[0].reviewStatus,'submitted');
  assert.equal((await a('/api/payment/webhook',{method:'POST',data:{status:'settled',orderId:order.orderId}})).status,503);
  assert.equal((await a('/api/wallet/topups/'+order.orderId+'/approve',{method:'POST',data:{}})).status,404);
  const db=new DatabaseSync(dbPath);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
  const operator=createWallet(db,{secret:'',bridgeUrl:'',bridgeToken:'',manualEnabled:false,paywayLink:''});
  try{
    assert.equal(operator.reviewQueue().length,2);assert.equal(operator.reviewQueue()[0].competingClaims,2);
    const approval={orderId:order.orderId,transactionRef:'ABC123',amountCents:500,reviewer:'test-operator',note:'Mock merchant settlement confirmed for test',action:'approved',verified:true};
    assert.throws(()=>operator.review({...approval,verified:false}),/Confirm verified/);
    assert.throws(()=>operator.review({...approval,amountCents:100}),/amount does not match/);
    assert.throws(()=>operator.review(approval),/Multiple customers/);
    assert.equal(operator.review({...approval,orderId:other.orderId,action:'rejected',note:'Incorrect customer claim'}).ok,true);
    assert.equal((await claim(b,other.orderId,'abc123')).status,409);
    // An actual CLI invocation against the same database, with TEST data only.
    const result=execFileSync(process.execPath,[fileURLToPath(new URL('../payway-review.mjs',import.meta.url)),'approve',order.orderId,'ABC123','500','test-operator','Mock merchant settlement confirmed for test','--merchant-verified'],{env:{...process.env,DB_PATH:dbPath},encoding:'utf8'});
    assert.equal(JSON.parse(result).balance,500);
    assert.equal(operator.review(approval).duplicate,true);
    assert.equal((await a('/api/wallet')).body.balance,500);
    assert.equal((await a('/api/wallet')).body.orders[0].status,'paid');
    assert.equal((await a('/api/wallet')).body.transactions.length,1);
    assert.equal((await b('/api/wallet')).body.balance,0);
    const after=(await b('/api/wallet/topups',{method:'POST',data:{packageId:'reader'}})).body;
    assert.equal((await claim(b,after.orderId,'abc123')).status,409);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM topup_review_audit').get().n,2);
  }finally{db.close();}
});
test('manual PayWay mode is opt-in and refuses unsafe URLs or off-rate packages',async t=>{
  const base={dbPath:':memory:',cmsOptions:{url:'',token:''},paymentOptions:{secret:'',bridgeUrl:'',bridgeToken:'',paywayLink:'https://link.payway.com.kh/ABAPAYTESTONLY',manualEnabled:false}};
  const app=await start(createApp(base));t.after(()=>app.close());
  const c=client(app.url);await c('/api/auth/register',{method:'POST',data:{email:'c@example.test',password:'strong-password-12345'}});
  assert.equal((await c('/api/wallet')).body.paymentMode,'disabled');
  assert.equal((await c('/api/wallet/topups',{method:'POST',data:{packageId:'starter'}})).status,503);
  assert.throws(()=>createApp({...base,paymentOptions:{...base.paymentOptions,manualEnabled:true,paywayLink:'https://link.payway.com.kh.evil.example/ABAPAY123'}}),/Invalid ABA/);
  assert.throws(()=>createApp({...base,paymentOptions:{...base.paymentOptions,packages:[{id:'bonus',coins:550,amountCents:500}]}}),/100 coins/);
});

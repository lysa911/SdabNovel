import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const require=(value,status,message)=>{if(!value)throw fail(status,message)};
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
const price=n=>n===0||positive(n);
const defaults=[{id:'starter',coins:100,amountCents:100},{id:'reader',coins:550,amountCents:500},{id:'enthusiast',coins:1200,amountCents:1000}];

export function createWallet(db,{secret=process.env.PAYMENT_WEBHOOK_SECRET,bridgeUrl=process.env.PAYMENT_BRIDGE_URL,bridgeToken=process.env.PAYMENT_BRIDGE_TOKEN,packages=process.env.COIN_PACKAGES?JSON.parse(process.env.COIN_PACKAGES):defaults,production=false}={}){
  require(Array.isArray(packages)&&packages.length>0&&packages.length<=20&&packages.every(p=>/^[a-z0-9-]{1,32}$/.test(p.id)&&positive(p.coins)&&positive(p.amountCents))&&new Set(packages.map(p=>p.id)).size===packages.length,500,'Invalid coin packages');
  if(secret||bridgeUrl||bridgeToken){require(typeof secret==='string'&&secret.length>=32&&bridgeUrl&&bridgeToken,500,'Configure all payment secrets and bridge URL');const url=new URL(bridgeUrl);require(url.protocol==='https:'||(!production&&url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)),500,'Payment bridge must use HTTPS');}
  const enabled=!!(secret&&bridgeUrl&&bridgeToken);
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallets(user_id TEXT PRIMARY KEY REFERENCES users(id),balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0 AND balance<=100000000));
    CREATE TABLE IF NOT EXISTS wallet_ledger(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), delta INTEGER NOT NULL CHECK(delta!=0),balance_after INTEGER NOT NULL CHECK(balance_after>=0),kind TEXT NOT NULL,reference TEXT NOT NULL UNIQUE,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_user ON wallet_ledger(user_id,created);
    CREATE TABLE IF NOT EXISTS entitlements(user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,chapter INTEGER NOT NULL CHECK(chapter>=0),coins INTEGER NOT NULL CHECK(coins>=0),created INTEGER NOT NULL,PRIMARY KEY(user_id,slug,chapter));
    CREATE TABLE IF NOT EXISTS topup_orders(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),package_id TEXT NOT NULL,coins INTEGER NOT NULL CHECK(coins>0),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),status TEXT NOT NULL CHECK(status IN ('pending','paid')),provider_txn TEXT UNIQUE,checkout_url TEXT,created INTEGER NOT NULL,paid_at INTEGER);
  `);
  const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
  const balance=id=>db.prepare('SELECT balance FROM wallets WHERE user_id=?').get(id)?.balance??0;
  const owned=(id,slug,chapter)=>!!id&&!!db.prepare('SELECT 1 FROM entitlements WHERE user_id=? AND slug=? AND chapter IN (0,?)').get(id,slug,chapter);
  const access=(id,book)=>({bookOwned:owned(id,book.slug,0),bookPrice:book.bookPrice??null,chapters:book.chapters.map(c=>({no:c.no,price:c.price,unlocked:c.price===0||owned(id,book.slug,c.no)}))});
  function move(id,delta,kind,ref){
    const next=balance(id)+delta;
    require(next>=0,402,'Not enough coins. Top up your wallet.');
    require(next<=100000000,409,'Wallet balance limit reached');
    db.prepare('INSERT INTO wallets(user_id,balance) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET balance=excluded.balance').run(id,next);
    db.prepare('INSERT INTO wallet_ledger VALUES(?,?,?,?,?,?,?)').run(randomUUID(),id,delta,next,kind,ref,Date.now());
    return next;
  }
  function purchase(id,book,chapter,expectedPrice){
    return atomic(()=>{
      const item=chapter===0?null:book.chapters.find(c=>c.no===chapter);
      require(chapter===0?book.chapters.length>0&&price(book.bookPrice):!!item,404,'Purchase unavailable');
      const cost=chapter===0?book.bookPrice:item.price;
      require(price(cost),409,'Price unavailable');
      if(owned(id,book.slug,chapter)||cost===0&&chapter!==0)return {balance:balance(id),alreadyOwned:true,access:access(id,book)};
      require(expectedPrice===cost,409,'Price changed. Refresh before purchasing.');
      if(cost)move(id,-cost,chapter===0?'novel_purchase':'chapter_purchase','purchase:'+id+':'+book.slug+':'+chapter);
      db.prepare('INSERT INTO entitlements VALUES(?,?,?,?,?)').run(id,book.slug,chapter,cost,Date.now());
      return {balance:balance(id),alreadyOwned:false,access:access(id,book)};
    });
  }
  const snapshot=id=>({balance:balance(id),paymentsEnabled:enabled,packages,transactions:db.prepare('SELECT delta,balance_after AS balanceAfter,kind,reference,created FROM wallet_ledger WHERE user_id=? ORDER BY created DESC,rowid DESC LIMIT 100').all(id).map(({reference,...r})=>r),orders:db.prepare('SELECT id,coins,amount_cents AS amountCents,status,created,checkout_url AS checkoutUrl FROM topup_orders WHERE user_id=? ORDER BY created DESC LIMIT 30').all(id)});
  async function topup(id,packageId){
    require(enabled,503,'Payments are not configured yet.');
    const p=packages.find(x=>x.id===packageId);require(p,400,'Unknown coin package');
    const order=randomUUID();
    db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES(?,?,?,?,?,'pending',?)").run(order,id,p.id,p.coins,p.amountCents,Date.now());
    let response;
    try{
      const res=await fetch(bridgeUrl,{method:'POST',headers:{Authorization:'Bearer '+bridgeToken,'Content-Type':'application/json','Idempotency-Key':order},body:JSON.stringify({orderId:order,amountCents:p.amountCents,currency:'USD'}),redirect:'error',signal:AbortSignal.timeout(10000)});
      require(res.ok,502,'Payment checkout unavailable; no coins credited');
      response=await res.json();
      const url=new URL(response.checkoutUrl);require(url.protocol==='https:'&&!url.username&&!url.password,502,'Invalid checkout URL');
      db.prepare('UPDATE topup_orders SET checkout_url=? WHERE id=?').run(url.href,order);
      return {orderId:order,checkoutUrl:url.href,status:'pending'};
    }catch{throw fail(502,'Payment checkout unavailable; no coins credited');}
  }
  function settle(raw,headers){
    require(enabled,503,'Payments are not configured');
    const stamp=headers['x-payment-timestamp'],signature=headers['x-payment-signature'];
    require(typeof stamp==='string'&&/^\d{10}$/.test(stamp)&&Math.abs(Date.now()/1000-Number(stamp))<=300&&typeof signature==='string'&&/^[a-f0-9]{64}$/.test(signature),401,'Invalid payment signature');
    const expected=createHmac('sha256',secret).update(stamp+'.').update(raw).digest();
    require(timingSafeEqual(expected,Buffer.from(signature,'hex')),401,'Invalid payment signature');
    let event;try{event=JSON.parse(raw.toString())}catch{throw fail(400,'Invalid payment event')}
    require(event&&event.status==='settled'&&event.currency==='USD'&&typeof event.orderId==='string'&&typeof event.transactionId==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(event.transactionId)&&positive(event.amountCents),400,'Invalid settlement event');
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=?').get(event.orderId);
      require(order&&order.amount_cents===event.amountCents,409,'Order or amount mismatch');
      if(order.status==='paid'){require(order.provider_txn===event.transactionId,409,'Order already settled with a different transaction');return {ok:true,duplicate:true};}
      require(!db.prepare('SELECT 1 FROM topup_orders WHERE provider_txn=?').get(event.transactionId),409,'Transaction already used');
      move(order.user_id,order.coins,'topup','payment:'+event.transactionId);
      db.prepare("UPDATE topup_orders SET status='paid',provider_txn=?,paid_at=? WHERE id=?").run(event.transactionId,Date.now(),order.id);
      return {ok:true,duplicate:false};
    });
  }
  return {snapshot,access,owned,purchase,topup,settle,enabled};
}

import { randomUUID, createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { validKhqr, renderKhqr } from './khqr.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const require=(value,status,message)=>{if(!value)throw fail(status,message)};
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
const price=n=>n===0||positive(n);
const defaults=[{id:'starter',coins:100,amountCents:100},{id:'reader',coins:500,amountCents:500},{id:'enthusiast',coins:1000,amountCents:1000}];

export function createWallet(db,{secret=process.env.PAYMENT_WEBHOOK_SECRET,bridgeUrl=process.env.PAYMENT_BRIDGE_URL,bridgeToken=process.env.PAYMENT_BRIDGE_TOKEN,packages=process.env.COIN_PACKAGES?JSON.parse(process.env.COIN_PACKAGES):defaults,paywayLink=process.env.PAYWAY_PAYMENT_LINK,manualEnabled=process.env.PAYWAY_MANUAL_ENABLED==='true',qrEnabled=process.env.PAYWAY_QR_ENABLED==='true',statusUrl=process.env.PAYMENT_BRIDGE_STATUS_URL,merchantId=process.env.PAYMENT_MERCHANT_ID,production=false}={}){
  require(Array.isArray(packages)&&packages.length>0&&packages.length<=20&&packages.every(p=>p.id!=='custom'&&/^[a-z0-9-]{1,32}$/.test(p.id)&&positive(p.coins)&&positive(p.amountCents)&&p.coins===p.amountCents)&&new Set(packages.map(p=>p.id)).size===packages.length,500,'Invalid coin packages: 100 coins must equal USD $1');
  if(secret||bridgeUrl||bridgeToken){require(typeof secret==='string'&&secret.length>=32&&bridgeUrl&&bridgeToken,500,'Configure all payment secrets and bridge URL');const url=new URL(bridgeUrl);require(url.protocol==='https:'||(url.protocol==='http:'&&['127.0.0.1','localhost','payway-bridge'].includes(url.hostname)),500,'Payment bridge must use HTTPS');}
  const bridgeEnabled=!!(secret&&bridgeUrl&&bridgeToken);
  let paywayUrl=null;
  if(paywayLink){
    const url=new URL(paywayLink);
    require(url.protocol==='https:'&&url.hostname==='link.payway.com.kh'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/ABAPAY[A-Za-z0-9]+$/.test(url.pathname),500,'Invalid ABA PayWay payment link');
    paywayUrl=url.href;
  }
  require(!manualEnabled||paywayUrl,500,'Set PAYWAY_PAYMENT_LINK before enabling manual PayWay payments');
  require(!(manualEnabled&&bridgeEnabled),500,'Choose one payment mode');
  const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(v);
  if(qrEnabled){
    require(bridgeEnabled&&paywayUrl&&statusUrl&&validId(merchantId),500,'Configure the trusted KHQR bridge, merchant identity, PayWay link and status URL');
    const u=new URL(statusUrl),b=new URL(bridgeUrl);
    require(u.origin===b.origin&&!u.username&&!u.password&&!u.hash,500,'Payment status URL must use the trusted bridge origin');
  }
  const mode=manualEnabled?'payway-manual':qrEnabled?'payway-qr':bridgeEnabled?'bridge':'disabled';
  const enabled=mode!=='disabled';
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallets(user_id TEXT PRIMARY KEY REFERENCES users(id),balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0 AND balance<=100000000));
    CREATE TABLE IF NOT EXISTS wallet_ledger(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), delta INTEGER NOT NULL CHECK(delta!=0),balance_after INTEGER NOT NULL CHECK(balance_after>=0),kind TEXT NOT NULL,reference TEXT NOT NULL UNIQUE,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_user ON wallet_ledger(user_id,created);
    CREATE TABLE IF NOT EXISTS entitlements(user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,chapter INTEGER NOT NULL CHECK(chapter>=0),coins INTEGER NOT NULL CHECK(coins>=0),created INTEGER NOT NULL,PRIMARY KEY(user_id,slug,chapter));
    CREATE TABLE IF NOT EXISTS topup_orders(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),package_id TEXT NOT NULL,coins INTEGER NOT NULL CHECK(coins>0),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),status TEXT NOT NULL CHECK(status IN ('pending','paid')),provider_txn TEXT UNIQUE,checkout_url TEXT,created INTEGER NOT NULL,paid_at INTEGER);
  `);
  // Additive migration of the original top-up schema. Existing bridge orders
  // retain their captured rate, provider references, and settlement path.
  if(!db.prepare('PRAGMA table_info(topup_orders)').all().some(c=>c.name==='channel')){
    db.exec("ALTER TABLE topup_orders ADD COLUMN channel TEXT NOT NULL DEFAULT 'bridge' CHECK(channel IN ('bridge','payway-manual'))");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS topup_qr_attempts(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),attempt_id TEXT UNIQUE,checkout_id TEXT UNIQUE,merchant_id TEXT NOT NULL,qr_hash TEXT UNIQUE,qr_image TEXT,expires INTEGER,status TEXT NOT NULL CHECK(status IN ('creating','pending','scanned','processing','verifying','expired','failed','paid')),next_poll INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS qr_next_poll ON topup_qr_attempts(next_poll);
    CREATE TABLE IF NOT EXISTS topup_claims(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('submitted','rejected','approved')),submitted_at INTEGER NOT NULL,reviewed_at INTEGER,reviewer TEXT,review_note TEXT);
    CREATE INDEX IF NOT EXISTS topup_claims_ref ON topup_claims(transaction_ref);
    CREATE TABLE IF NOT EXISTS topup_review_audit(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('approved','rejected')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_update BEFORE UPDATE ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'Append-only ledger'); END;
    CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_delete BEFORE DELETE ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'Append-only ledger'); END;
    CREATE TRIGGER IF NOT EXISTS topup_review_audit_no_update BEFORE UPDATE ON topup_review_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS topup_review_audit_no_delete BEFORE DELETE ON topup_review_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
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
  const snapshot=id=>({balance:balance(id),paymentsEnabled:enabled,paymentMode:mode,packages,transactions:db.prepare('SELECT delta,balance_after AS balanceAfter,kind,reference,created FROM wallet_ledger WHERE user_id=? ORDER BY created DESC,rowid DESC LIMIT 100').all(id).map(({reference,...r})=>r),orders:db.prepare(`SELECT o.id,o.coins,o.amount_cents AS amountCents,o.status,o.created,o.checkout_url AS checkoutUrl,CASE WHEN q.order_id IS NOT NULL THEN 'payway-qr' ELSE o.channel END AS channel,c.status AS reviewStatus,c.transaction_ref AS transactionRef,
    CASE WHEN o.status='paid' THEN 'paid' WHEN q.status='creating' AND o.created<? THEN 'failed' WHEN q.expires<=? AND q.status IN ('pending','scanned','processing') THEN 'expired' ELSE q.status END AS qrStatus,q.expires AS expiresAt,
    CASE WHEN o.status='pending' AND q.expires>? AND q.status IN ('pending','scanned','processing') THEN q.qr_image END AS qrImage
    FROM topup_orders o LEFT JOIN topup_claims c ON c.order_id=o.id LEFT JOIN topup_qr_attempts q ON q.order_id=o.id WHERE o.user_id=? ORDER BY o.created DESC LIMIT 30`).all(Date.now()-30000,Date.now(),Date.now(),id)});
  async function bridgeRequest(url,data,{order,signal,timeout=10000}={}){
    const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+bridgeToken,'Content-Type':'application/json',...(order?{'Idempotency-Key':order}:{})},body:JSON.stringify(data),redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)});
    require(res.ok,502,'Payment provider unavailable');
    return await res.json();
  }
  function checkoutUrl(value){
    const url=new URL(value);require(url.protocol==='https:'&&!url.username&&!url.password,502,'Invalid checkout URL');return url.href;
  }
  function checkBinding(event,order,q){
    require(event.orderId===order.id&&event.amountCents===order.amount_cents&&event.currency==='USD'&&event.attemptId===q.attempt_id&&event.checkoutId===q.checkout_id&&event.merchantId===q.merchant_id&&validId(q.attempt_id)&&validId(q.checkout_id),409,'Payment order, amount, merchant or checkout mismatch');
  }
  async function topup(id,packageId,amountCents){
    require(enabled,503,'Payments are not configured yet.');
    const p=packageId==='custom'?(mode==='payway-qr'&&Number.isSafeInteger(amountCents)&&amountCents>=100&&amountCents<=10000?{id:'custom',coins:amountCents,amountCents}:null):packages.find(x=>x.id===packageId);require(p,400,'Unknown coin package or amount (USD $1–$100)');
    if(mode==='payway-qr')require(db.prepare("SELECT COUNT(*) AS n FROM topup_qr_attempts q JOIN topup_orders o ON o.id=q.order_id WHERE o.user_id=? AND o.status='pending' AND ((q.status='creating' AND o.created>?) OR (q.expires>? AND q.status IN ('pending','scanned','processing','verifying')))").get(id,Date.now()-30000,Date.now()).n<3,429,'Finish or wait for your existing QR payments first');
    const order=randomUUID();
    if(mode==='payway-manual'){
      // The public merchant link is reusable and cannot prove which user paid.
      // Never call it or generate a bank checkout on behalf of the reader.
      db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,checkout_url,created,channel) VALUES(?,?,?,?,?,'pending',?,?,'payway-manual')").run(order,id,p.id,p.coins,p.amountCents,paywayUrl,Date.now());
      return {orderId:order,checkoutUrl:paywayUrl,status:'pending',channel:mode,amountCents:p.amountCents,coins:p.coins};
    }
    if(mode==='payway-qr'){
      atomic(()=>{
        db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES(?,?,?,?,?,'pending',?)").run(order,id,p.id,p.coins,p.amountCents,Date.now());
        db.prepare("INSERT INTO topup_qr_attempts(order_id,merchant_id,status,next_poll) VALUES(?,?,'creating',?)").run(order,merchantId,Date.now());
      });
      try{
        const r=await bridgeRequest(bridgeUrl,{orderId:order,amountCents:p.amountCents,currency:'USD',paymentMode:'khqr',paymentLink:paywayUrl,merchantId},{order,timeout:45000});
        require(r.orderId===order&&r.amountCents===p.amountCents&&r.currency==='USD'&&r.merchantId===merchantId&&validId(r.attemptId)&&validId(r.checkoutId)&&Number.isSafeInteger(r.expiresAt)&&r.expiresAt>Date.now()&&r.expiresAt<=Date.now()+900000&&validKhqr(r.qrString,p.amountCents),502,'Invalid provider KHQR checkout');
        const url=r.checkoutUrl?checkoutUrl(r.checkoutUrl):null,qrImage=renderKhqr(r.qrString);
        atomic(()=>{
          db.prepare("UPDATE topup_qr_attempts SET attempt_id=?,checkout_id=?,qr_hash=?,qr_image=?,expires=?,status='pending',next_poll=? WHERE order_id=?").run(r.attemptId,r.checkoutId,createHash('sha256').update(r.qrString).digest('hex'),qrImage,r.expiresAt,Date.now(),order);
          db.prepare('UPDATE topup_orders SET checkout_url=? WHERE id=?').run(url,order);
        });
        return {orderId:order,checkoutUrl:url,channel:mode,status:'pending',qrStatus:'pending',qrImage,expiresAt:r.expiresAt,amountCents:p.amountCents,coins:p.coins};
      }catch{
        db.prepare("UPDATE topup_qr_attempts SET status='failed' WHERE order_id=? AND status='creating'").run(order);
        throw fail(502,'Could not create a fresh verified ABA QR. No coins were credited.');
      }
    }
    db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES(?,?,?,?,?,'pending',?)").run(order,id,p.id,p.coins,p.amountCents,Date.now());
    let response;
    try{
      response=await bridgeRequest(bridgeUrl,{orderId:order,amountCents:p.amountCents,currency:'USD'},{order});
      const url=checkoutUrl(response.checkoutUrl);
      db.prepare('UPDATE topup_orders SET checkout_url=? WHERE id=?').run(url,order);
      return {orderId:order,checkoutUrl:url,status:'pending'};
    }catch{throw fail(502,'Payment checkout unavailable; no coins credited');}
  }
  function settle(raw,headers){
    require(bridgeEnabled,503,'Automatic payments are not configured');
    const stamp=headers['x-payment-timestamp'],signature=headers['x-payment-signature'];
    require(typeof stamp==='string'&&/^\d{10}$/.test(stamp)&&Math.abs(Date.now()/1000-Number(stamp))<=300&&typeof signature==='string'&&/^[a-f0-9]{64}$/.test(signature),401,'Invalid payment signature');
    const expected=createHmac('sha256',secret).update(stamp+'.').update(raw).digest();
    require(timingSafeEqual(expected,Buffer.from(signature,'hex')),401,'Invalid payment signature');
    let event;try{event=JSON.parse(raw.toString())}catch{throw fail(400,'Invalid payment event')}
    return settleVerified(event);
  }
  function settleVerified(event){
    require(event&&event.status==='settled'&&event.currency==='USD'&&typeof event.orderId==='string'&&typeof event.transactionId==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(event.transactionId)&&positive(event.amountCents),400,'Invalid settlement event');
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=?').get(event.orderId);
      require(order&&order.channel==='bridge'&&order.amount_cents===event.amountCents,409,'Order or amount mismatch');
      const q=db.prepare('SELECT * FROM topup_qr_attempts WHERE order_id=?').get(order.id);
      if(q)checkBinding(event,order,q);
      if(order.status==='paid'){require(order.provider_txn===event.transactionId,409,'Order already settled with a different transaction');return {ok:true,duplicate:true};}
      require(!db.prepare('SELECT 1 FROM topup_orders WHERE upper(provider_txn)=upper(?)').get(event.transactionId),409,'Transaction already used');
      move(order.user_id,order.coins,'topup','payment:'+event.transactionId);
      db.prepare("UPDATE topup_orders SET status='paid',provider_txn=?,paid_at=? WHERE id=?").run(event.transactionId,Date.now(),order.id);
      if(q)db.prepare("UPDATE topup_qr_attempts SET status='paid',qr_image=NULL WHERE order_id=?").run(order.id);
      return {ok:true,duplicate:false};
    });
  }
  // Poll trusted provider status independently of the reader's browser.
  // 'approved' is only a checkout signal. Only verified 'settled' credits.
  let polling=false,closed=false;
  const controller=new AbortController();
  async function pollPending(){
    if(!qrEnabled||polling||closed)return;
    polling=true;
    try{
      const now=Date.now();
      const pending=db.prepare(`SELECT q.*,o.amount_cents FROM topup_qr_attempts q JOIN topup_orders o ON o.id=q.order_id
        WHERE o.status='pending' AND q.attempt_id IS NOT NULL AND q.next_poll<=? AND q.expires>? ORDER BY q.next_poll LIMIT 8`).all(now,now-86400000);
      await Promise.all(pending.map(async q=>{
        db.prepare('UPDATE topup_qr_attempts SET next_poll=? WHERE order_id=?').run(now+(q.expires>now?3000:60000),q.order_id);
        try{
          const event=await bridgeRequest(statusUrl,{orderId:q.order_id,attemptId:q.attempt_id,checkoutId:q.checkout_id,merchantId:q.merchant_id},{signal:controller.signal});
          if(closed)return;
          const order=db.prepare('SELECT * FROM topup_orders WHERE id=?').get(q.order_id);
          checkBinding(event,order,q);
          if(event.status==='settled'){settleVerified(event);return;}
          const status=({request_qr:'pending',pending:'pending',scanned:'scanned',rqpay:'processing','processing-payment':'processing',processing:'processing',approved:'verifying',expired:'expired',failed:'failed'})[event.status];
          require(status,502,'Unknown provider status');
          // Never regress an approved checkout to unpaid; retain it for reconciliation.
          db.prepare("UPDATE topup_qr_attempts SET status=CASE WHEN status='verifying' AND ?!='verifying' THEN status WHEN status IN ('expired','failed') AND ? IN ('pending','scanned','processing') THEN status ELSE ? END WHERE order_id=? AND status!='paid'").run(status,status,status,q.order_id);
        }catch{ /* No credit on timeouts, invalid status or mismatched payment. Retry safely. */ }
      }));
    }finally{polling=false;}
  }
  function stopPolling(){closed=true;controller.abort();}
  const normalizeRef=value=>{
    require(typeof value==='string'&&/^[A-Za-z0-9_.:-]{4,160}$/.test(value.trim()),400,'Enter the valid ABA transaction/reference number');
    return value.trim().toUpperCase();
  };
  function claim(id,orderId,reference){
    const txn=normalizeRef(reference);
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=? AND user_id=?').get(orderId,id);
      const qrAttempt=order?.channel==='bridge'?db.prepare('SELECT * FROM topup_qr_attempts WHERE order_id=?').get(orderId):null;
      const now=Date.now();
      const qrFallbackAllowed=!!qrAttempt&&(qrAttempt.status==='expired'||qrAttempt.status==='failed'||qrAttempt.status==='verifying'||(qrAttempt.status==='creating'&&order.created<=now-30000)||(Number.isFinite(qrAttempt.expires)&&qrAttempt.expires<=now));
      require(order&&(order.channel==='payway-manual'||qrFallbackAllowed),404,'Top-up order not found');
      require(order.status==='pending',409,'This top-up has already been credited');
      require(!db.prepare('SELECT 1 FROM topup_orders WHERE upper(provider_txn)=?').get(txn),409,'This reference has already been used; contact support');
      const claim=db.prepare('SELECT * FROM topup_claims WHERE order_id=?').get(orderId);
      if(claim?.status==='submitted'){
        require(claim.transaction_ref===txn,409,'This order is already under review; contact support to correct it');
        return {ok:true,reviewStatus:'submitted'};
      }
      require(!(claim?.status==='rejected'&&claim.transaction_ref===txn),409,'This reference was rejected; contact support or enter a corrected reference');
      db.prepare(`INSERT INTO topup_claims(order_id,transaction_ref,status,submitted_at) VALUES(?,?,'submitted',?)
       ON CONFLICT(order_id) DO UPDATE SET transaction_ref=excluded.transaction_ref,status='submitted',submitted_at=excluded.submitted_at,reviewed_at=NULL,reviewer=NULL,review_note=NULL`).run(orderId,txn,Date.now());
      return {ok:true,reviewStatus:'submitted'};
    });
  }
  // Operator-only functions: exposed through the local server CLI, never an
  // HTTP route or Directus editor permissions. A reference is NOT proof.
  const reviewQueue=()=>db.prepare(`SELECT o.id AS orderId,u.email,o.amount_cents AS amountCents,o.coins,o.created,c.transaction_ref AS transactionRef,c.submitted_at AS submittedAt,
    (SELECT COUNT(*) FROM topup_claims AS other WHERE other.transaction_ref=c.transaction_ref AND other.status='submitted') AS competingClaims
    FROM topup_claims c JOIN topup_orders o ON o.id=c.order_id JOIN users u ON u.id=o.user_id
    WHERE o.channel IN ('payway-manual','bridge') AND o.status='pending' AND c.status='submitted' ORDER BY c.submitted_at LIMIT 500`).all();
  function review({orderId,transactionRef,amountCents,reviewer,note,action,verified=false}){
    const txn=normalizeRef(transactionRef);
    require(['approved','rejected'].includes(action)&&typeof reviewer==='string'&&reviewer.trim().length>=2&&reviewer.length<=120&&typeof note==='string'&&note.trim().length>=5&&note.length<=500,400,'Reviewer and review note are required');
    if(action==='approved')require(verified===true&&positive(amountCents),400,'Confirm verified merchant settlement and exact USD amount');
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=?').get(orderId);
      const entry=db.prepare('SELECT * FROM topup_claims WHERE order_id=?').get(orderId);
      require(order&&['payway-manual','bridge'].includes(order.channel)&&entry&&entry.transaction_ref===txn,404,'Matching manual claim not found');
      if(order.status==='paid'){
        require(action==='approved'&&order.provider_txn===txn&&order.amount_cents===amountCents,409,'Order already settled');
        return {ok:true,duplicate:true,balance:balance(order.user_id)};
      }
      require(entry.status==='submitted',409,'Claim is not awaiting review');
      if(action==='approved'){
        require(order.amount_cents===amountCents,409,'Verified USD amount does not match the order');
        require(!db.prepare('SELECT 1 FROM topup_orders WHERE upper(provider_txn)=?').get(txn),409,'This transaction has already been credited');
        const competition=db.prepare("SELECT COUNT(*) AS n FROM topup_claims WHERE transaction_ref=? AND status='submitted'").get(txn).n;
        require(competition===1,409,'Multiple customers claimed this reference. Verify ownership and reject the incorrect claims first.');
        move(order.user_id,order.coins,'topup','payment:'+txn);
        db.prepare("UPDATE topup_orders SET status='paid',provider_txn=?,paid_at=? WHERE id=?").run(txn,Date.now(),orderId);
        db.prepare("UPDATE topup_qr_attempts SET status='paid',qr_image=NULL WHERE order_id=?").run(orderId);
      }
      db.prepare('UPDATE topup_claims SET status=?,reviewed_at=?,reviewer=?,review_note=? WHERE order_id=?').run(action,Date.now(),reviewer.trim(),note.trim(),orderId);
      db.prepare('INSERT INTO topup_review_audit VALUES(?,?,?,?,?,?,?)').run(randomUUID(),orderId,txn,action,reviewer.trim(),note.trim(),Date.now());
      return {ok:true,duplicate:false,balance:balance(order.user_id)};
    });
  }
  return {snapshot,access,owned,purchase,topup,settle,claim,review,reviewQueue,enabled,mode,pollPending,stopPolling};
}

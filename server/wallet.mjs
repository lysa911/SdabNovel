import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const require=(value,status,message)=>{if(!value)throw fail(status,message)};
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
const price=n=>n===0||positive(n);
const defaults=[{id:'starter',coins:100,amountCents:100},{id:'reader',coins:500,amountCents:500},{id:'enthusiast',coins:1000,amountCents:1000}];

export function createWallet(db,{secret=process.env.PAYMENT_WEBHOOK_SECRET,bridgeUrl=process.env.PAYMENT_BRIDGE_URL,bridgeToken=process.env.PAYMENT_BRIDGE_TOKEN,packages=process.env.COIN_PACKAGES?JSON.parse(process.env.COIN_PACKAGES):defaults,paywayLink=process.env.PAYWAY_PAYMENT_LINK,manualEnabled=process.env.PAYWAY_MANUAL_ENABLED==='true',production=false}={}){
  require(Array.isArray(packages)&&packages.length>0&&packages.length<=20&&packages.every(p=>/^[a-z0-9-]{1,32}$/.test(p.id)&&positive(p.coins)&&positive(p.amountCents)&&p.coins===p.amountCents)&&new Set(packages.map(p=>p.id)).size===packages.length,500,'Invalid coin packages: 100 coins must equal USD $1');
  if(secret||bridgeUrl||bridgeToken){require(typeof secret==='string'&&secret.length>=32&&bridgeUrl&&bridgeToken,500,'Configure all payment secrets and bridge URL');const url=new URL(bridgeUrl);require(url.protocol==='https:'||(!production&&url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)),500,'Payment bridge must use HTTPS');}
  const bridgeEnabled=!!(secret&&bridgeUrl&&bridgeToken);
  let paywayUrl=null;
  if(paywayLink){
    const url=new URL(paywayLink);
    require(url.protocol==='https:'&&url.hostname==='link.payway.com.kh'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/ABAPAY[A-Za-z0-9]+$/.test(url.pathname),500,'Invalid ABA PayWay payment link');
    paywayUrl=url.href;
  }
  require(!manualEnabled||paywayUrl,500,'Set PAYWAY_PAYMENT_LINK before enabling manual PayWay payments');
  require(!(manualEnabled&&bridgeEnabled),500,'Choose one payment mode');
  const mode=manualEnabled?'payway-manual':bridgeEnabled?'bridge':'disabled';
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
    CREATE TABLE IF NOT EXISTS topup_claims(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('submitted','rejected','approved')),submitted_at INTEGER NOT NULL,reviewed_at INTEGER,reviewer TEXT,review_note TEXT);
    CREATE INDEX IF NOT EXISTS topup_claims_ref ON topup_claims(transaction_ref);
    CREATE TABLE IF NOT EXISTS topup_review_audit(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('approved','rejected')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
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
  const snapshot=id=>({balance:balance(id),paymentsEnabled:enabled,paymentMode:mode,packages,transactions:db.prepare('SELECT delta,balance_after AS balanceAfter,kind,reference,created FROM wallet_ledger WHERE user_id=? ORDER BY created DESC,rowid DESC LIMIT 100').all(id).map(({reference,...r})=>r),orders:db.prepare(`SELECT o.id,o.coins,o.amount_cents AS amountCents,o.status,o.created,o.checkout_url AS checkoutUrl,o.channel,c.status AS reviewStatus,c.transaction_ref AS transactionRef FROM topup_orders o LEFT JOIN topup_claims c ON c.order_id=o.id WHERE o.user_id=? ORDER BY o.created DESC LIMIT 30`).all(id)});
  async function topup(id,packageId){
    require(enabled,503,'Payments are not configured yet.');
    const p=packages.find(x=>x.id===packageId);require(p,400,'Unknown coin package');
    const order=randomUUID();
    if(mode==='payway-manual'){
      // The public merchant link is reusable and cannot prove which user paid.
      // Never call it or generate a bank checkout on behalf of the reader.
      db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,checkout_url,created,channel) VALUES(?,?,?,?,?,'pending',?,?,'payway-manual')").run(order,id,p.id,p.coins,p.amountCents,paywayUrl,Date.now());
      return {orderId:order,checkoutUrl:paywayUrl,status:'pending',channel:mode,amountCents:p.amountCents,coins:p.coins};
    }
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
    require(bridgeEnabled,503,'Automatic payments are not configured');
    const stamp=headers['x-payment-timestamp'],signature=headers['x-payment-signature'];
    require(typeof stamp==='string'&&/^\d{10}$/.test(stamp)&&Math.abs(Date.now()/1000-Number(stamp))<=300&&typeof signature==='string'&&/^[a-f0-9]{64}$/.test(signature),401,'Invalid payment signature');
    const expected=createHmac('sha256',secret).update(stamp+'.').update(raw).digest();
    require(timingSafeEqual(expected,Buffer.from(signature,'hex')),401,'Invalid payment signature');
    let event;try{event=JSON.parse(raw.toString())}catch{throw fail(400,'Invalid payment event')}
    require(event&&event.status==='settled'&&event.currency==='USD'&&typeof event.orderId==='string'&&typeof event.transactionId==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(event.transactionId)&&positive(event.amountCents),400,'Invalid settlement event');
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=?').get(event.orderId);
      require(order&&order.channel==='bridge'&&order.amount_cents===event.amountCents,409,'Order or amount mismatch');
      if(order.status==='paid'){require(order.provider_txn===event.transactionId,409,'Order already settled with a different transaction');return {ok:true,duplicate:true};}
      require(!db.prepare('SELECT 1 FROM topup_orders WHERE upper(provider_txn)=upper(?)').get(event.transactionId),409,'Transaction already used');
      move(order.user_id,order.coins,'topup','payment:'+event.transactionId);
      db.prepare("UPDATE topup_orders SET status='paid',provider_txn=?,paid_at=? WHERE id=?").run(event.transactionId,Date.now(),order.id);
      return {ok:true,duplicate:false};
    });
  }
  const normalizeRef=value=>{
    require(typeof value==='string'&&/^[A-Za-z0-9_.:-]{4,160}$/.test(value.trim()),400,'Enter the valid ABA transaction/reference number');
    return value.trim().toUpperCase();
  };
  function claim(id,orderId,reference){
    const txn=normalizeRef(reference);
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=? AND user_id=?').get(orderId,id);
      require(order&&order.channel==='payway-manual',404,'Top-up order not found');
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
    WHERE o.channel='payway-manual' AND o.status='pending' AND c.status='submitted' ORDER BY c.submitted_at LIMIT 500`).all();
  function review({orderId,transactionRef,amountCents,reviewer,note,action,verified=false}){
    const txn=normalizeRef(transactionRef);
    require(['approved','rejected'].includes(action)&&typeof reviewer==='string'&&reviewer.trim().length>=2&&reviewer.length<=120&&typeof note==='string'&&note.trim().length>=5&&note.length<=500,400,'Reviewer and review note are required');
    if(action==='approved')require(verified===true&&positive(amountCents),400,'Confirm verified merchant settlement and exact USD amount');
    return atomic(()=>{
      const order=db.prepare('SELECT * FROM topup_orders WHERE id=?').get(orderId);
      const entry=db.prepare('SELECT * FROM topup_claims WHERE order_id=?').get(orderId);
      require(order&&order.channel==='payway-manual'&&entry&&entry.transaction_ref===txn,404,'Matching manual claim not found');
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
      }
      db.prepare('UPDATE topup_claims SET status=?,reviewed_at=?,reviewer=?,review_note=? WHERE order_id=?').run(action,Date.now(),reviewer.trim(),note.trim(),orderId);
      db.prepare('INSERT INTO topup_review_audit VALUES(?,?,?,?,?,?,?)').run(randomUUID(),orderId,txn,action,reviewer.trim(),note.trim(),Date.now());
      return {ok:true,duplicate:false,balance:balance(order.user_id)};
    });
  }
  return {snapshot,access,owned,purchase,topup,settle,claim,review,reviewQueue,enabled,mode};
}

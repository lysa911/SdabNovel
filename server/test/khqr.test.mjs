import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { createWallet } from '../wallet.mjs';
import { validKhqr,renderKhqr,crc16 } from '../khqr.mjs';

const secret='a-test-secret-with-at-least-32-characters';
const token='test-only-bridge-token';
const merchant='test-merchant';
const paywayLink='https://link.payway.com.kh/ABAPAYBF6119852';
const tlv=(tag,value)=>tag+String(Buffer.byteLength(value)).padStart(2,'0')+value;
function qr(cents,ref,mode='12',currency='840'){
  // Synthetic EMV payload; not a real or payable QR.
  const raw=tlv('00','01')+tlv('01',mode)+tlv('30','test-merchant')+tlv('53',currency)+tlv('54',(cents/100).toFixed(2))+tlv('58','KH')+tlv('59','TEST')+tlv('62',ref)+'6304';
  return raw+crc16(Buffer.from(raw));
}
const signature=event=>{
  const raw=Buffer.from(JSON.stringify(event)),stamp=String(Math.floor(Date.now()/1000));
  return [raw,{'x-payment-timestamp':stamp,'x-payment-signature':createHmac('sha256',secret).update(stamp+'.').update(raw).digest('hex')}];
};

test('KHQR integrity checks reject static, wrong USD amount/currency, corrupt CRC, and locally renders exact QR payload',()=>{
  assert.equal(crc16(Buffer.from('123456789')),'29B1');
  const raw=qr(250,'order-1');
  assert(validKhqr(raw,250));assert(!validKhqr(raw,251));
  assert(!validKhqr(qr(250,'order-1','11'),250));
  assert(!validKhqr(qr(250,'order-1','12','116'),250));
  assert(!validKhqr(raw.slice(0,-4)+'0000',250));
  const image=renderKhqr(raw);assert.match(image,/^data:image\/gif;base64,/);
  assert.equal(Buffer.from(image.split(',')[1],'base64').subarray(0,6).toString(),'GIF87a');
  assert.notEqual(image,renderKhqr(qr(250,'order-2')));
});

test('LD-style QR checkout: unique order, custom amount, auto verification, expiry, binding and replay protection',async t=>{
  const db=new DatabaseSync(':memory:');
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES ('alice'),('bob');");
  let creation='valid',latestStatus='request_qr',override={},lastCreate;
  const attempts=new Map();
  const provider=createServer(async(req,res)=>{
    assert.equal(req.headers.authorization,'Bearer '+token);
    const chunks=[];for await(const c of req)chunks.push(c);const data=JSON.parse(Buffer.concat(chunks));
    res.setHeader('Content-Type','application/json');
    if(req.url==='/checkout'){
      lastCreate=data;assert.equal(req.headers['idempotency-key'],data.orderId);assert.equal(data.paymentLink,paywayLink);assert.equal(data.paymentMode,'khqr');
      const info={orderId:data.orderId,amountCents:data.amountCents,currency:'USD',attemptId:'attempt-'+data.orderId,checkoutId:'checkout-'+data.orderId,merchantId:merchant,expiresAt:Date.now()+180000,qrString:qr(data.amountCents,data.orderId),checkoutUrl:'https://checkout.example.test/'+data.orderId};
      if(creation==='bad-amount')info.qrString=qr(data.amountCents+1,data.orderId);
      if(creation==='wrong-merchant')info.merchantId='another-merchant';
      if(creation==='reused')info.qrString=attempts.values().next().value.qrString;
      attempts.set(data.orderId,info);return res.end(JSON.stringify(info));
    }
    const info=attempts.get(data.orderId);
    assert.equal(data.attemptId,info.attemptId);assert.equal(data.checkoutId,info.checkoutId);
    const {orderId,amountCents,currency,attemptId,checkoutId,merchantId}=info;
    return res.end(JSON.stringify({orderId,amountCents,currency,attemptId,checkoutId,merchantId,status:latestStatus,transactionId:'txn-'+orderId,...override}));
  });
  await new Promise(r=>provider.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+provider.address().port;
  const wallet=createWallet(db,{secret,bridgeUrl:base+'/checkout',bridgeToken:token,paywayLink,qrEnabled:true,statusUrl:base+'/status',merchantId:merchant});
  t.after(async()=>{wallet.stopPolling();await new Promise(r=>provider.close(r));db.close();});
  const poll=async()=>{db.exec('UPDATE topup_qr_attempts SET next_poll=0');await wallet.pollPending();};
  const snap=()=>wallet.snapshot('alice');
  assert.equal(snap().paymentMode,'payway-qr');
  await assert.rejects(wallet.topup('alice','custom',99),/Unknown coin/);
  await assert.rejects(wallet.topup('alice','custom',250.5),/Unknown coin/);
  const order=await wallet.topup('alice','custom',250);assert.equal(order.coins,250);assert.equal(lastCreate.amountCents,250);assert.equal(order.qrImage,renderKhqr(attempts.get(order.orderId).qrString));
  assert.equal(snap().balance,0);assert.equal(wallet.snapshot('bob').orders.length,0);
  assert.throws(()=>wallet.claim('alice',order.orderId,'REF123'),/not found/);
  latestStatus='scanned';await poll();assert.equal(snap().orders[0].qrStatus,'scanned');assert.equal(snap().balance,0);
  latestStatus='approved';await poll();assert.equal(snap().orders[0].qrStatus,'verifying');assert.equal(snap().orders[0].qrImage,null);assert.equal(snap().balance,0);
  const info=attempts.get(order.orderId),event={orderId:order.orderId,attemptId:info.attemptId,checkoutId:info.checkoutId,merchantId:merchant,currency:'USD',amountCents:250,status:'settled',transactionId:'verified-250'};
  assert.throws(()=>wallet.settle(...signature({...event,merchantId:'wrong'})),/mismatch/);
  assert.throws(()=>wallet.settle(...signature({...event,checkoutId:'wrong'})),/mismatch/);
  assert.throws(()=>wallet.settle(...signature({...event,attemptId:undefined})),/mismatch/);
  assert.throws(()=>wallet.settle(...signature({...event,amountCents:249})),/mismatch/);
  assert.throws(()=>wallet.settle(...signature({...event,status:'approved'})),/Invalid settlement/);
  latestStatus='settled';override={merchantId:'wrong'};await poll();assert.equal(snap().balance,0);
  // Expiry never credits. A verified later settlement for the SAME attempt is accepted.
  db.prepare('UPDATE topup_qr_attempts SET expires=? WHERE order_id=?').run(Date.now()-1000,order.orderId);
  override={transactionId:event.transactionId};await poll();assert.equal(snap().balance,250);
  assert.deepEqual(wallet.settle(...signature(event)),{ok:true,duplicate:true});
  assert.equal(snap().balance,250);assert.equal(snap().orders[0].qrStatus,'paid');assert.equal(snap().transactions.length,1);
  creation='reused';await assert.rejects(wallet.topup('bob','custom',250),/fresh verified ABA QR/);
  creation='bad-amount';await assert.rejects(wallet.topup('alice','starter'),/fresh verified ABA QR/);
  creation='wrong-merchant';await assert.rejects(wallet.topup('alice','starter'),/fresh verified ABA QR/);
  creation='valid';latestStatus='pending';override={};
  const second=await wallet.topup('bob','starter');const next=attempts.get(second.orderId);
  assert.notEqual(next.checkoutId,info.checkoutId);assert.notEqual(next.qrString,info.qrString);
  db.prepare('UPDATE topup_qr_attempts SET expires=? WHERE order_id=?').run(Date.now()-1000,second.orderId);
  assert.equal(wallet.snapshot('bob').orders[0].qrStatus,'expired');assert.equal(wallet.snapshot('bob').orders[0].qrImage,null);
  assert.throws(()=>wallet.settle(...signature({...event,orderId:second.orderId,amountCents:100,attemptId:next.attemptId,checkoutId:next.checkoutId})),/Transaction already used/);
  latestStatus='settled';await poll();assert.equal(wallet.snapshot('bob').balance,100);assert.equal(snap().balance,250);
});

// Run only on the trusted application host, with access to the production DB.
// Check real merchant settlement and customer ownership in ABA Merchant Portal
// before approving; a customer supplied reference or screenshot is not proof.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createWallet } from './wallet.mjs';

const [command,orderId,transactionRef,rawAmount,reviewer,note,confirmation]=process.argv.slice(2);
const path=resolve(process.env.DB_PATH||'.data/sdabnovel.sqlite');
if(!existsSync(path))throw Error('Application database does not exist. Set DB_PATH to the actual app database.');
const db=new DatabaseSync(path);
try{
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const wallet=createWallet(db,{secret:'',bridgeUrl:'',bridgeToken:'',paywayLink:'',manualEnabled:false,qrEnabled:false,statusUrl:'',merchantId:''});
  if(command==='list'){
    console.table(wallet.reviewQueue());
  }else if(command==='approve'){
    if(!/^\d+$/.test(rawAmount||'')||confirmation!=='--merchant-verified')throw Error('Usage: approve ORDER_ID VERIFIED_TRANSACTION_REF USD_CENTS REVIEWER "Merchant verification note" --merchant-verified');
    const result=wallet.review({orderId,transactionRef,amountCents:Number(rawAmount),reviewer,note,action:'approved',verified:true});
    console.log(JSON.stringify(result));
  }else if(command==='reject'){
    // Reject takes the same positional arguments; provide 0 for amount.
    if(rawAmount!=='0'||confirmation!==undefined)throw Error('Usage: reject ORDER_ID TRANSACTION_REF 0 REVIEWER "Reason"');
    console.log(JSON.stringify(wallet.review({orderId,transactionRef,reviewer,note,action:'rejected'})));
  }else throw Error('Usage: node server/payway-review.mjs list | approve ... | reject ...');
}finally{db.close();}

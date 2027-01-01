// Operator-only CLI. Run only on the trusted application host with access to
// the app database. KHQRPay webhook events are the only source of fulfilment;
// this tool is for reviewing flags and applying explicit staff actions.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createWallet } from './wallet.mjs';

const USAGE = `Usage: node server/khqrpay-review.mjs <command>

Commands:
  summary
  flags [open|resolved|all]
  orders [pending|paid|cancelled|held|refunded|all]
  resolve-flag FLAG_ID REVIEWER "resolution note"
  hold ORDER_ID REVIEWER "note" --confirm
  release ORDER_ID REVIEWER "note" --confirm
  cancel ORDER_ID REVIEWER "note" --confirm
  refund ORDER_ID REVIEWER "note" --confirm-refund

Run with DB_PATH pointing at the app database (default .data/sdabnovel.sqlite).`;

const [command, ...args] = process.argv.slice(2);
const path = resolve(process.env.DB_PATH || '.data/sdabnovel.sqlite');
if (!existsSync(path)) throw Error('Application database does not exist. Set DB_PATH to the actual app database.');
const db = new DatabaseSync(path);
try {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const wallet = createWallet(db, { secretKey: '', webhookSecret: '' });
  const requireConfirm = (value, flag) => {
    if (value !== flag) throw Error(USAGE);
  };

  if (command === 'summary') {
    console.log(JSON.stringify(wallet.summary(), null, 2));
  } else if (command === 'flags' || command === 'list') {
    const status = command === 'list' ? 'open' : args[0] || 'open';
    if (!['open', 'resolved', 'all'].includes(status)) throw Error(USAGE);
    console.log(JSON.stringify(wallet.reviewFlags(status), null, 2));
  } else if (command === 'orders') {
    const status = args[0] || 'all';
    if (!['pending', 'paid', 'cancelled', 'held', 'refunded', 'all'].includes(status)) throw Error(USAGE);
    console.log(JSON.stringify(wallet.listOrdersForReview(status), null, 2));
  } else if (command === 'resolve-flag') {
    const [flagId, reviewer, note, extra] = args;
    if (!flagId || !reviewer || !note || extra !== undefined) throw Error(USAGE);
    console.log(JSON.stringify(wallet.resolveReviewFlag({ flagId, reviewer, note }), null, 2));
  } else if (command === 'hold') {
    const [orderId, reviewer, note, confirmation, extra] = args;
    requireConfirm(confirmation, '--confirm');
    if (!orderId || !reviewer || !note || extra !== undefined) throw Error(USAGE);
    console.log(JSON.stringify(wallet.holdOrder({ orderId, reviewer, note }), null, 2));
  } else if (command === 'release') {
    const [orderId, reviewer, note, confirmation, extra] = args;
    requireConfirm(confirmation, '--confirm');
    if (!orderId || !reviewer || !note || extra !== undefined) throw Error(USAGE);
    console.log(JSON.stringify(wallet.releaseOrder({ orderId, reviewer, note }), null, 2));
  } else if (command === 'cancel') {
    const [orderId, reviewer, note, confirmation, extra] = args;
    requireConfirm(confirmation, '--confirm');
    if (!orderId || !reviewer || !note || extra !== undefined) throw Error(USAGE);
    console.log(JSON.stringify(wallet.cancelOrder({ orderId, reviewer, note }), null, 2));
  } else if (command === 'refund') {
    const [orderId, reviewer, note, confirmation, extra] = args;
    requireConfirm(confirmation, '--confirm-refund');
    if (!orderId || !reviewer || !note || extra !== undefined) throw Error(USAGE);
    console.log(JSON.stringify(wallet.refundOrder({ orderId, reviewer, note }), null, 2));
  } else {
    throw Error(USAGE);
  }
} finally {
  db.close();
}

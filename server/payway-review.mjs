// Run only on the trusted application host, with access to the production DB.
// Check real merchant settlement and customer ownership in ABA Merchant Portal
// before approving; a customer supplied reference or screenshot is not proof.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createWallet } from './wallet.mjs';

const [command, orderId, arg2, arg3, arg4, arg5, arg6] = process.argv.slice(2);
const path = resolve(process.env.DB_PATH || '.data/sdabnovel.sqlite');
if (!existsSync(path)) throw Error('Application database does not exist. Set DB_PATH to the actual app database.');
const db = new DatabaseSync(path);
try {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const wallet = createWallet(db, {
    secret: '',
    bridgeUrl: '',
    bridgeToken: '',
    paywayLink: '',
    manualEnabled: false,
    qrEnabled: false,
    sandboxEnabled: false,
    statusUrl: '',
    merchantId: '',
  });
  if (command === 'list') {
    console.table(wallet.reviewQueue());
  } else if (command === 'approve') {
    const [transactionRef, rawAmount, reviewer, note, confirmation] = [arg2, arg3, arg4, arg5, arg6];
    if (!/^\d+$/.test(rawAmount || '') || confirmation !== '--merchant-verified') {
      throw Error('Usage: approve ORDER_ID VERIFIED_TRANSACTION_REF USD_CENTS REVIEWER "Merchant verification note" --merchant-verified');
    }
    const result = wallet.review({ orderId, transactionRef, amountCents: Number(rawAmount), reviewer, note, action: 'approved', verified: true });
    console.log(JSON.stringify(result));
  } else if (command === 'reject') {
    const [transactionRef, rawAmount, reviewer, note, confirmation] = [arg2, arg3, arg4, arg5, arg6];
    if (rawAmount !== '0' || confirmation !== undefined) {
      throw Error('Usage: reject ORDER_ID TRANSACTION_REF 0 REVIEWER "Reason"');
    }
    console.log(JSON.stringify(wallet.review({ orderId, transactionRef, reviewer, note, action: 'rejected' })));
  } else if (command === 'sub-list') {
    console.table(wallet.reviewSubscriptionQueue());
  } else if (command === 'sub-approve') {
    const [transactionRef, rawAmount, reviewer, note, confirmation] = [arg2, arg3, arg4, arg5, arg6];
    if (!/^\d+$/.test(rawAmount || '') || confirmation !== '--merchant-verified') {
      throw Error('Usage: sub-approve ORDER_ID VERIFIED_TRANSACTION_REF USD_CENTS REVIEWER "Merchant verification note" --merchant-verified');
    }
    const result = wallet.reviewSubscription({
      orderId,
      transactionRef,
      amountCents: Number(rawAmount),
      reviewer,
      note,
      action: 'approved',
      verified: true,
    });
    console.log(JSON.stringify(result));
  } else if (command === 'sub-reject') {
    const [transactionRef, rawAmount, reviewer, note, confirmation] = [arg2, arg3, arg4, arg5, arg6];
    if (rawAmount !== '0' || confirmation !== undefined) {
      throw Error('Usage: sub-reject ORDER_ID TRANSACTION_REF 0 REVIEWER "Reason"');
    }
    console.log(JSON.stringify(wallet.reviewSubscription({ orderId, transactionRef, reviewer, note, action: 'rejected' })));
  } else if (command === 'sub-refund') {
    const [reviewer, note, confirmation] = [arg2, arg3, arg4];
    if (confirmation !== '--confirm-refund') {
      throw Error('Usage: sub-refund ORDER_ID REVIEWER "Refund reason" --confirm-refund');
    }
    console.log(JSON.stringify(wallet.refundSubscription({ orderId, reviewer, note })));
  } else if (command === 'summary') {
    const count = (sql, ...args) => db.prepare(sql).get(...args)?.n ?? 0;
    const nowMs = Date.now();
    const byStatus = table => db.prepare(`SELECT status, COUNT(*) AS n FROM ${table} GROUP BY status ORDER BY status`).all();
    const summary = {
      generatedAt: new Date(nowMs).toISOString(),
      users: count('SELECT COUNT(*) AS n FROM users'),
      activeSessions: count('SELECT COUNT(*) AS n FROM sessions WHERE expires>?', nowMs),
      walletBalanceTotalCoins: count('SELECT COALESCE(SUM(balance),0) AS n FROM wallets'),
      permanentEntitlements: count('SELECT COUNT(*) AS n FROM entitlements'),
      activeMonthlyPasses: count("SELECT COUNT(*) AS n FROM subscriptions WHERE status='active' AND expires_at>?", nowMs),
      topupOrdersByStatus: byStatus('topup_orders'),
      topupPendingClaims: count("SELECT COUNT(*) AS n FROM topup_claims WHERE status='submitted'"),
      subscriptionOrdersByStatus: byStatus('subscription_orders'),
      subscriptionPendingClaims: count("SELECT COUNT(*) AS n FROM subscription_claims WHERE status='submitted'"),
      recentSubscriptionAudit: db
        .prepare('SELECT id,order_id,user_id,action,actor,note,created FROM subscription_audit ORDER BY created DESC LIMIT 10')
        .all(),
    };
    console.log(JSON.stringify(summary, null, 2));
  } else {
    throw Error('Usage: node server/payway-review.mjs summary | list | approve ... | reject ... | sub-list | sub-approve ... | sub-reject ... | sub-refund ...');
  }
} finally {
  db.close();
}

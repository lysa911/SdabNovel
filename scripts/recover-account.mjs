// Staff-only account recovery CLI for SdabNovel (local server access required).
// Self-service email recovery requires an email delivery provider in production.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const scrypt = promisify(scryptCb);
const [command, rawEmail, arg3, arg4, arg5, arg6] = process.argv.slice(2);

if (!['reset-password', 'revoke-sessions'].includes(command)) {
  throw Error(
    'Usage: node scripts/recover-account.mjs reset-password EMAIL NEW_PASSWORD REVIEWER "NOTE" --confirm | revoke-sessions EMAIL REVIEWER "NOTE" --confirm'
  );
}

const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw Error('Enter a valid account email address');
}

const isReset = command === 'reset-password';
const newPassword = isReset ? arg3 : null;
const reviewer = isReset ? arg4 : arg3;
const note = isReset ? arg5 : arg4;
const confirmation = isReset ? arg6 : arg5;

if (confirmation !== '--confirm') {
  throw Error('Add --confirm to perform this account recovery action');
}
if (!reviewer || reviewer.trim().length < 2 || reviewer.length > 120) {
  throw Error('Reviewer name is required (2–120 characters)');
}
if (!note || note.trim().length < 5 || note.length > 500) {
  throw Error('Recovery note is required (5–500 characters)');
}
if (isReset && (typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128)) {
  throw Error('New password must be 12–128 characters');
}

const path = resolve(process.env.DB_PATH || '.data/sdabnovel.sqlite');
if (!existsSync(path)) {
  throw Error('Application database does not exist. Set DB_PATH to the actual app database.');
}

const db = new DatabaseSync(path);
try {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS account_recovery_audit(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL CHECK(action IN ('reset-password','revoke-sessions')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS account_recovery_audit_no_update BEFORE UPDATE ON account_recovery_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS account_recovery_audit_no_delete BEFORE DELETE ON account_recovery_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
  `);
  const user = db.prepare('SELECT id, email FROM users WHERE lower(email)=?').get(email);
  if (!user) throw Error('Account not found');

  let salt = null;
  let hash = null;
  if (isReset) {
    salt = randomBytes(16).toString('hex');
    hash = (await scrypt(newPassword, salt, 64)).toString('hex');
  }

  const now = Date.now();
  db.exec('BEGIN IMMEDIATE');
  try {
    if (isReset) {
      db.prepare('UPDATE users SET salt=?, hash=? WHERE id=?').run(salt, hash, user.id);
    }
    const revoked = db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id).changes;
    db.prepare('INSERT INTO account_recovery_audit VALUES(?,?,?,?,?,?)').run(
      randomUUID(),
      user.id,
      command,
      reviewer.trim(),
      note.trim(),
      now
    );
    db.exec('COMMIT');
    console.log(
      JSON.stringify({
        ok: true,
        action: command,
        userId: user.id,
        email: user.email,
        sessionsRevoked: Number(revoked),
      })
    );
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
} finally {
  db.close();
}

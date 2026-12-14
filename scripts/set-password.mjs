// Change a user's password directly in Firestore (needed once for the demo accounts).
// Usage: node --env-file=.dev.vars scripts/set-password.mjs <email> <new password>
import crypto from 'node:crypto';
import {cert, initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Usage: node --env-file=.dev.vars scripts/set-password.mjs <email> <new password (min. 8 characters)>');
  process.exit(1);
}
initializeApp({credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const users = await getFirestore().collection('users').where('email', '==', email.toLowerCase()).get();
if (users.empty) {
  console.error('User not found: ' + email);
  process.exit(1);
}
// Same format as src/lib/db.ts: pbkdf2$iterations$salt$digest
const iterations = 10000;
const salt = crypto.randomBytes(16);
const digest = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
await users.docs[0].ref.update({pw: `pbkdf2$${iterations}$${salt.toString('hex')}$${digest}`});
console.log('Password updated.');

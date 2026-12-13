// Change a user's password directly in Firestore.
// Usage: node --env-file=.env scripts/set-password.mjs <email> <new password>
import crypto from 'node:crypto';
import {applicationDefault, cert, initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Usage: node --env-file=.env scripts/set-password.mjs <email> <new password (min. 8 characters)>');
  process.exit(1);
}
const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
initializeApp({credential: raw ? cert(JSON.parse(raw)) : applicationDefault()});
const users = await getFirestore().collection('users').where('email', '==', email.toLowerCase()).get();
if (users.empty) {
  console.error('User not found: ' + email);
  process.exit(1);
}
const salt = crypto.randomBytes(8).toString('hex'); // same format as src/lib/db.ts
await users.docs[0].ref.update({pw: salt + ':' + crypto.scryptSync(password, salt, 32).toString('hex')});
console.log('Password updated. Restart the server so it picks up the change.');

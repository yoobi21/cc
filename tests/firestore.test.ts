// Checks the Firestore REST layer against a small fake Google server (token endpoint + Firestore API).
// Run with: npx tsx tests/firestore.test.ts
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import {setEnv} from '../src/lib/env';
import {invalidate, load, save, check} from '../src/lib/db';

const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
const account = {
  project_id: 'demo-project',
  client_email: 'svc@demo-project.iam.gserviceaccount.com',
  private_key: privateKey.export({type: 'pkcs8', format: 'pem'}).toString(),
};

const store = new Map<string, any>(); // "col/id" -> fields
let tokenRequests = 0;
const prefix = '/v1/projects/demo-project/databases/(default)/documents';

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url!, 'http://x');
  const body = await new Promise<string>((ok) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => ok(d));
  });
  const send = (code: number, data: any = {}) => {
    res.writeHead(code, {'content-type': 'application/json'});
    res.end(JSON.stringify(data));
  };

  if (url.pathname === '/token') {
    tokenRequests++;
    const jwt = new URLSearchParams(body).get('assertion')!;
    const [h, c, s] = jwt.split('.');
    assert.ok(
      crypto.verify('RSA-SHA256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, 'base64url')),
      'JWT signature must verify',
    );
    const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
    assert.equal(claims.iss, account.client_email);
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/datastore');
    return send(200, {access_token: 'tok-123', expires_in: 3600});
  }
  if (req.headers.authorization !== 'Bearer tok-123') return send(401, {error: 'unauthenticated'});

  if (req.method === 'POST' && url.pathname === `${prefix}:commit`) {
    for (const w of JSON.parse(body).writes) {
      if (w.update) store.set(w.update.name.split('/documents/')[1], w.update.fields);
      else store.delete(w.delete.split('/documents/')[1]);
    }
    return send(200, {writeResults: []});
  }
  const rest = url.pathname.slice(prefix.length + 1); // "col" or "col/id"
  if (rest.includes('/')) {
    return store.has(rest)
      ? send(200, {
          name: `projects/demo-project/databases/(default)/documents/${rest}`,
          fields: store.get(rest),
        })
      : send(404);
  }
  const documents = [...store]
    .filter(([k]) => k.startsWith(rest + '/'))
    .map(([k, fields]) => ({name: `projects/demo-project/databases/(default)/documents/${k}`, fields}));
  return send(200, documents.length ? {documents} : {});
});

await new Promise<void>((ok) => server.listen(0, ok));
const port = (server.address() as any).port;
setEnv({
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify(account),
  GOOGLE_TOKEN_URL: `http://localhost:${port}/token`,
  FIRESTORE_URL: `http://localhost:${port}`,
});

// 1) Empty project: demo data is written on first load.
let db = await load();
assert.equal(db.users.length, 2);
assert.ok(
  store.has('users/u1') && store.has('vehicles/v1') && store.has('models/m1'),
  'seed documents written',
);
assert.deepEqual(
  db.vehicles.find((v: any) => v.id === 'v1').h,
  [96, 93, 90, 88, 92],
  'arrays of numbers round-trip',
);
assert.equal(await check('admin123', db.users[0].pw), true, 'seeded admin password verifies (PBKDF2)');

// 2) Changes are saved as targeted updates/deletes, including a session.
const writesBefore = store.size;
db.users.push({
  id: 'u9',
  name: 'Dosen',
  email: 'dosen@kampus.ac.id',
  pw: 'x',
  role: 'user',
  perms: ['vehicle:edit'],
});
db.vehicles = db.vehicles.filter((v: any) => v.id !== 'v2');
db.vehicles[0].odo = 24000.5; // non-integer number
db.sessions['tok-abc'] = 'u9';
await save(db);
assert.ok(store.has('users/u9') && store.has('sessions/tok-abc'));
assert.ok(!store.has('vehicles/v2'), 'deleted vehicle removed in Firestore');
assert.deepEqual(store.get('vehicles/v1').odo, {doubleValue: 24000.5});
assert.deepEqual(store.get('vehicles/v1').h.arrayValue.values[0], {integerValue: '96'});

// 3) A fresh request reads everything back, loading only its own session.
invalidate();
db = await load('tok-abc');
assert.equal(db.sessions['tok-abc'], 'u9');
assert.deepEqual(db.users.find((u: any) => u.id === 'u9').perms, ['vehicle:edit']);
assert.equal(db.vehicles.find((v: any) => v.id === 'v1').odo, 24000.5);
assert.equal(
  db.vehicles.find((v: any) => v.id === 'v2'),
  undefined,
);

// 4) Logout deletes the session document; the token is requested only once.
delete db.sessions['tok-abc'];
await save(db);
assert.ok(!store.has('sessions/tok-abc'));
assert.equal(tokenRequests, 1, 'access token is reused');

console.log(
  `OK: Firestore REST layer verified (${store.size} documents, ${tokenRequests} token request, was ${writesBefore} before changes)`,
);
server.close();

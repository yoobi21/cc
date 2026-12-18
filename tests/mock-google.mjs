// Fake Google token + Firestore server for local end-to-end tests.
// Usage: node tests/mock-google.mjs <port> <service-account-output.json>
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const [port, saFile] = [Number(process.argv[2]), process.argv[3]];
const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
fs.writeFileSync(saFile, JSON.stringify({project_id: 'demo-project', client_email: 'svc@demo-project.iam.gserviceaccount.com', private_key: privateKey.export({type: 'pkcs8', format: 'pem'}).toString()}));

const store = new Map(); // "collection/id" -> fields
const prefix = '/v1/projects/demo-project/databases/(default)/documents';
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let body = ''; for await (const c of req) body += c;
  const send = (code, data = {}) => { res.writeHead(code, {'content-type': 'application/json'}); res.end(JSON.stringify(data)); };
  if (url.pathname === '/token') {
    const [h, c, s] = new URLSearchParams(body).get('assertion').split('.');
    if (!crypto.verify('RSA-SHA256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, 'base64url'))) return send(401);
    return send(200, {access_token: 'tok', expires_in: 3600});
  }
  if (req.headers.authorization !== 'Bearer tok') return send(401);
  if (req.method === 'POST' && url.pathname === `${prefix}:commit`) {
    for (const w of JSON.parse(body).writes) w.update ? store.set(w.update.name.split('/documents/')[1], w.update.fields) : store.delete(w.delete.split('/documents/')[1]);
    return send(200, {writeResults: []});
  }
  const rest = decodeURIComponent(url.pathname.slice(prefix.length + 1));
  if (rest.includes('/')) return store.has(rest) ? send(200, {name: `projects/demo-project/databases/(default)/documents/${rest}`, fields: store.get(rest)}) : send(404);
  const documents = [...store].filter(([k]) => k.startsWith(rest + '/')).map(([k, fields]) => ({name: `projects/demo-project/databases/(default)/documents/${k}`, fields}));
  send(200, documents.length ? {documents} : {});
}).listen(port, () => console.log('mock google on', port));

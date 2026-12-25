// Minimal Firestore client over the REST API.
// It uses only fetch and Web Crypto, so it runs on Cloudflare Workers (where firebase-admin does not).
import {getEnv} from './env';

type Account = {project_id: string; client_email: string; private_key: string};
export type Write = {set?: {col: string; id: string; data: any}; del?: {col: string; id: string}};

const account = (): Account | null => {
  const val = getEnv('FIREBASE_SERVICE_ACCOUNT')?.trim();
  if (!val) return null;

  const raw = val.startsWith('{')
    ? val
    : new TextDecoder().decode(Uint8Array.from(atob(val), (c) => c.charCodeAt(0)));

  return JSON.parse(raw);
};
export const firestoreEnabled = () => Boolean(getEnv('FIREBASE_SERVICE_ACCOUNT')?.trim());

const tokenUrl = () => getEnv('GOOGLE_TOKEN_URL') ?? 'https://oauth2.googleapis.com/token';
const docsUrl = (a: Account) =>
  `${getEnv('FIRESTORE_URL') ?? 'https://firestore.googleapis.com'}/v1/projects/${a.project_id}/databases/(default)/documents`;

// ---------- Google OAuth for a service account (signed JWT, RS256) ----------
const base64Url = (data: string | ArrayBuffer) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

let token: {value: string; expires: number} | null = null; // reused while this Worker instance lives

let inflight: Promise<string> | null = null;

// Parallel requests share one token request instead of each asking for their own.
async function accessToken(a: Account): Promise<string> {
  if (token && token.expires - 60 > Math.floor(Date.now() / 1000)) return token.value;
  inflight ??= fetchToken(a).finally(() => (inflight = null));
  return inflight;
}

async function fetchToken(a: Account): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  const header = base64Url(JSON.stringify({alg: 'RS256', typ: 'JWT'}));
  const claims = base64Url(
    JSON.stringify({
      iss: a.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: tokenUrl(),
      iat: now,
      exp: now + 3600,
    }),
  );
  const cleanKey = a.private_key
    .replace(/\\n/g, '\n')
    .replace(/-----[^-]+-----/g, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const der = Uint8Array.from(atob(cleanKey), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der,
    {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(`${header}.${claims}`),
  );

  const res = await fetch(tokenUrl(), {
    method: 'POST',
    headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${base64Url(signature)}`,
    }),
  });
  if (!res.ok) {
  throw new Error(
    `Firebase login failed (${res.status}) [key_id=${(a as any).private_key_id}]: ${await res.text()}`,
  );
}

  const json: any = await res.json();
  token = {value: json.access_token, expires: now + (json.expires_in ?? 3600)};
  return token.value;
}


// ---------- JSON <-> Firestore value encoding ----------
const encode = (v: any): any =>
  v === null || v === undefined
    ? {nullValue: null}
    : typeof v === 'string'
      ? {stringValue: v}
      : typeof v === 'boolean'
        ? {booleanValue: v}
        : typeof v === 'number'
          ? Number.isInteger(v)
            ? {integerValue: String(v)}
            : {doubleValue: v}
          : Array.isArray(v)
            ? {arrayValue: {values: v.map(encode)}}
            : {mapValue: {fields: encodeFields(v)}};

const encodeFields = (o: any) =>
  Object.fromEntries(
    Object.entries(o)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => [k, encode(x)]),
  );

const decode = (v: any): any =>
  'stringValue' in v
    ? v.stringValue
    : 'integerValue' in v
      ? Number(v.integerValue)
      : 'doubleValue' in v
        ? v.doubleValue
        : 'booleanValue' in v
          ? v.booleanValue
          : 'arrayValue' in v
            ? (v.arrayValue.values ?? []).map(decode)
            : 'mapValue' in v
              ? decodeFields(v.mapValue.fields ?? {})
              : null;

const decodeFields = (f: any) => Object.fromEntries(Object.entries(f).map(([k, x]) => [k, decode(x)]));
const toDoc = (d: any) => ({id: String(d.name).split('/').pop(), ...decodeFields(d.fields ?? {})});

// ---------- Operations ----------
async function request(a: Account, url: string, init: RequestInit = {}, allow404 = false) {
  const res = await fetch(url, {
    ...init,
    headers: {authorization: `Bearer ${await accessToken(a)}`, 'content-type': 'application/json'},
  });
  if (res.status === 404 && !allow404) {
    throw new Error(
      'Firestore database not found (404). Create it in Firebase console > Firestore Database (Native mode) and check the project_id of the key.',
    );
  }
  if (!res.ok && res.status !== 404) throw new Error(`Firestore ${res.status}: ${await res.text()}`);
  return res;
}

// All documents of a collection (paged).
export async function listDocs(col: string): Promise<any[]> {
  const a = account()!;
  const out: any[] = [];
  let page = '';
  do {
    const res = await request(
      a,
      `${docsUrl(a)}/${col}?pageSize=300${page ? '&pageToken=' + encodeURIComponent(page) : ''}`,
    );
    const json: any = await res.json();
    out.push(...(json.documents ?? []).map(toDoc));
    page = json.nextPageToken ?? '';
  } while (page);
  return out;
}

export async function getDoc(col: string, id: string): Promise<any | null> {
  const a = account()!;
  const res = await request(a, `${docsUrl(a)}/${col}/${encodeURIComponent(id)}`, {}, true); // 404 = no such document
  return res.status === 404 ? null : toDoc(await res.json());
}

// Writes and deletes in one atomic request (Firestore allows up to 500 per commit).
export async function commit(writes: Write[]) {
  const a = account()!;
  const name = (col: string, id: string) =>
    `projects/${a.project_id}/databases/(default)/documents/${col}/${id}`;
  for (let i = 0; i < writes.length; i += 400) {
    await request(a, `${docsUrl(a)}:commit`, {
      method: 'POST',
      body: JSON.stringify({
        writes: writes
          .slice(i, i + 400)
          .map((w) =>
            w.set
              ? {update: {name: name(w.set.col, w.set.id), fields: encodeFields(w.set.data)}}
              : {delete: name(w.del!.col, w.del!.id)},
          ),
      }),
    });
  }
}

// Project id of the configured key (for the admin status card).
export const projectId = () => {
  try {
    return account()?.project_id;
  } catch {
    return undefined;
  }
};

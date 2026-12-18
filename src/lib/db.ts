// Data layer. The API works with one plain object ({users, vehicles, services, models, sessions});
// this file loads it from Firestore (or from memory when no Firebase key is configured) and saves only what changed.
import {getEnv} from './env';
import {commit, firestoreEnabled, getDoc, listDocs, projectId, type Write} from './firestore';

export const ALLP = ['vehicle:create', 'vehicle:edit', 'vehicle:delete', 'service:create'];
const COLLECTIONS = ['users', 'vehicles', 'services', 'models'] as const;

// ---------- Password hashing: PBKDF2 via Web Crypto (works on Workers, Node and browsers) ----------
// Iterations are kept low because Cloudflare's free plan allows only ~10 ms CPU per request.
// Raise PBKDF2_ITERATIONS (e.g. 600000) on a paid plan or another host; existing hashes keep their own count.
const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return hex(
    await crypto.subtle.deriveBits(
      {name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations},
      key,
      256,
    ),
  );
}

export async function hash(password: string) {
  const iterations = Number(getEnv('PBKDF2_ITERATIONS')) || 10000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iterations}$${hex(salt)}$${await derive(password, salt, iterations)}`;
}

export async function check(password: string, stored: string) {
  const [scheme, iterations, salt, digest] = stored.split('$');
  if (scheme !== 'pbkdf2') return false; // old scrypt hashes must be reset with scripts/set-password.mjs
  return (await derive(password, unhex(salt), Number(iterations))) === digest;
}

// ---------- Demo data for an empty database ----------
async function seed() {
  const admin = await hash(getEnv('ADMIN_PASSWORD') ?? 'admin123');
  const demo = await hash(getEnv('DEMO_PASSWORD') ?? 'demo1234');
  return {
    users: [
      {
        id: 'u1',
        name: 'Ian Foundation Admin',
        email: 'admin@ian.foundation',
        pw: admin,
        role: 'admin',
        perms: ALLP,
      },
      {
        id: 'u2',
        name: 'Alexander Hartono',
        email: 'alexander@hartono.family',
        pw: demo,
        role: 'user',
        perms: ['vehicle:create', 'vehicle:edit', 'service:create'],
      },
    ],
    vehicles: [
      {
        id: 'v1',
        owner: 'u2',
        name: 'Porsche 911 Turbo S',
        year: 2025,
        plate: 'B 911 IAN',
        vin: 'WP0ZZZ99ZRS123456',
        odo: 23410,
        status: 'active',
        h: [96, 93, 90, 88, 92],
        modelId: 'm1',
      },
      {
        id: 'v2',
        owner: 'u2',
        name: 'Bentley Continental GT',
        year: 2024,
        plate: 'B 1 CVY',
        vin: 'SCBCE63W9RC654321',
        odo: 31880,
        status: 'active',
        h: [84, 90, 68, 72, 81],
        modelId: 'm2',
      },
    ],
    services: [
      {
        id: 's1',
        vehicle: 'v1',
        date: '2026-09-14',
        component: 'Engine oil',
        odo: 21480,
        cost: 640,
        notes: 'Full synthetic 0W-40',
      },
    ],
    // Placeholder GLB files from the Khronos sample repo; replace them in the Showroom.
    models: [
      {
        id: 'm1',
        name: 'Concept Car',
        url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb',
      },
      {
        id: 'm2',
        name: 'Toy Car',
        url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb',
      },
    ],
  };
}

// ---------- Storage back-ends ----------
let memory: any = null; // used when FIREBASE_SERVICE_ACCOUNT is not set (local experiments only, lost on restart)
let cache: {at: number; data: any} | null = null; // short-lived copy so busy polling doesn't re-read Firestore each time
const CACHE_MS = 3000;
const snapshots = new WeakMap<object, any>(); // what each request loaded, to find out what it changed

export const invalidate = () => (cache = null);

async function readCollections() {
  if (cache && Date.now() - cache.at < CACHE_MS) return structuredClone(cache.data);
  let data: any;
  if (firestoreEnabled()) {
    data = {};
    await Promise.all(COLLECTIONS.map(async (c) => (data[c] = await listDocs(c))));
    if (!data.users.length) {
      data = await seed(); // first run on an empty project
      await commit(
        COLLECTIONS.flatMap((c) => data[c].map(({id, ...rest}: any) => ({set: {col: c, id, data: rest}}))),
      );
    }
  } else {
    memory ??= {...(await seed()), sessions: {}};
    data = Object.fromEntries(COLLECTIONS.map((c) => [c, memory[c]]));
  }
  cache = {at: Date.now(), data: structuredClone(data)};
  return data;
}

// Loads the data for one request. Only the caller's own session is read, never the whole sessions collection.
export async function load(sessionToken?: string): Promise<any> {
  const db = await readCollections();
  db.sessions = {};
  if (sessionToken) {
    const s = firestoreEnabled() ? await getDoc('sessions', sessionToken) : memory?.sessions?.[sessionToken];
    if (s?.uid) db.sessions[sessionToken] = s.uid;
  }
  snapshots.set(db, structuredClone(db));
  return db;
}

const docsOf = (db: any, col: string): Map<string, any> =>
  col === 'sessions'
    ? new Map(Object.entries(db.sessions ?? {}).map(([token, uid]) => [token, {uid}]))
    : new Map((db[col] ?? []).map(({id, ...rest}: any) => [id, rest]));

export async function save(db: any) {
  const before = snapshots.get(db) ?? {};
  const writes: Write[] = [];
  for (const col of [...COLLECTIONS, 'sessions']) {
    const next = docsOf(db, col);
    const prev = docsOf(before, col);
    for (const [id, data] of next)
      if (JSON.stringify(data) !== JSON.stringify(prev.get(id))) writes.push({set: {col, id, data}});
    for (const id of prev.keys()) if (!next.has(id)) writes.push({del: {col, id}});
  }
  if (!writes.length) return;

  if (firestoreEnabled()) await commit(writes);
  else {
    for (const w of writes) {
      const {col, id} = (w.set ?? w.del)!;
      if (col === 'sessions') {
        if (w.set) memory.sessions[id] = w.set.data;
        else delete memory.sessions[id];
      } else {
        memory[col] = memory[col].filter((x: any) => x.id !== id);
        if (w.set) memory[col].push({id, ...w.set.data});
      }
    }
  }
  invalidate();
  snapshots.set(db, structuredClone(db));
}

// ---------- Simulated telemetry (stand-in for the ESP32 feed) ----------
export function tele(v: any) {
  const now = Date.now() / 1000;
  const k = v.id.charCodeAt(1) || 1;
  const point = (t: number) => {
    const speed = 75 + 35 * Math.sin(t / 180 + k) + 8 * Math.sin(t / 37);
    return {
      t: t * 1000,
      speed,
      rpm: 1400 + speed * 26 + 250 * Math.sin(t / 23),
      accel: 1.8 + 1.5 * Math.sin(t / 90 + k),
      eff: 10.5 + 2 * Math.sin(t / 260 + k) - speed / 90,
    };
  };
  const [bat, cool, tire, brake, oil] = v.h;
  return {
    live: {
      bat: 12.6 - (100 - bat) * 0.02 + 0.05 * Math.sin(now),
      cool: 88 + (100 - cool) * 0.4 + 2 * Math.sin(now / 9),
      tire: 36 - (100 - tire) * 0.05 + 0.1 * Math.sin(now / 13),
      brake,
      oil: 52 - (100 - oil) * 0.1 + 1.2 * Math.sin(now / 7),
      ...point(now),
    },
    series: Array.from({length: 30}, (_, i) => point(now - (29 - i) * 60)),
  };
}

// Tells an admin whether the database is really connected (shown in the admin panel).
export async function storeStatus() {
  if (!firestoreEnabled())
    return {store: 'memory', ok: false, message: 'FIREBASE_SERVICE_ACCOUNT is not set.'};
  try {
    const users = await listDocs('users');
    return {store: 'firestore', ok: true, project: projectId(), users: users.length};
  } catch (e: any) {
    return {
      store: 'firestore',
      ok: false,
      project: projectId(),
      message: String(e?.message ?? e).slice(0, 300),
    };
  }
}

// Firestore-backed store.
//
// The API routes work with one in-memory object ({users, vehicles, services, models, sessions}).
// `load()` returns a copy of it, `save()` writes only what changed to Firestore and refreshes the cache.
// Firestore is read once per server start, so telemetry polling does not cost reads.
// (Single-server design. For several instances, switch to per-document reads/writes.)
import crypto from 'node:crypto';
import fs from 'node:fs';
import {applicationDefault, cert, getApps, initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

export const ALLP = ['vehicle:create', 'vehicle:edit', 'vehicle:delete', 'service:create'];
const COLLECTIONS = ['users', 'vehicles', 'services', 'models', 'sessions'] as const;

// ---------- Password hashing ----------
export const hash = (password: string, salt = crypto.randomBytes(8).toString('hex')) =>
  salt + ':' + crypto.scryptSync(password, salt, 32).toString('hex');
export const check = (password: string, stored: string) => hash(password, stored.split(':')[0]) === stored;

// ---------- Firestore connection ----------
function firestore() {
  if (!getApps().length) {
    // FIREBASE_SERVICE_ACCOUNT holds the service-account JSON; otherwise Google default credentials are used.
    const raw = import.meta.env.FIREBASE_SERVICE_ACCOUNT ?? process.env.FIREBASE_SERVICE_ACCOUNT;
    initializeApp({credential: raw ? cert(JSON.parse(raw)) : applicationDefault()});
  }
  return getFirestore();
}

// Documents are stored without their id (the id is the document name).
const toDocs = (db: any, col: string): Map<string, any> =>
  col === 'sessions'
    ? new Map(Object.entries(db.sessions).map(([token, uid]) => [token, {uid}]))
    : new Map(db[col].map(({id, ...rest}: any) => [id, rest]));

function seed() {
  return {
    users: [
      {
        id: 'u1',
        name: 'Ian Foundation Admin',
        email: 'admin@ian.foundation',
        pw: hash(process.env.ADMIN_PASSWORD ?? 'admin123'),
        role: 'admin',
        perms: ALLP,
      },
      {
        id: 'u2',
        name: 'Alexander Hartono',
        email: 'alexander@hartono.family',
        pw: hash(process.env.DEMO_PASSWORD ?? 'demo1234'),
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
    // Placeholder GLB files from the Khronos sample repo. Replace them with your own models in the admin panel.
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
    sessions: {} as Record<string, string>,
  };
}

// Without Firebase credentials the data lives in a local file instead (development only).
const LOCAL_FILE = 'data.json';
const useFirestore = () =>
  Boolean(
    import.meta.env.FIREBASE_SERVICE_ACCOUNT ??
    process.env.FIREBASE_SERVICE_ACCOUNT ??
    process.env.GOOGLE_APPLICATION_CREDENTIALS ??
    process.env.K_SERVICE, // set automatically on Google Cloud Run, which authenticates by itself
  );

let cache: any = null;

async function readAll() {
  if (!useFirestore()) {
    return fs.existsSync(LOCAL_FILE)
      ? JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8'))
      : {users: [], vehicles: [], services: [], models: [], sessions: {}};
  }
  const db: any = {sessions: {}};
  for (const col of COLLECTIONS) {
    const snap = await firestore().collection(col).get();
    if (col === 'sessions') snap.forEach((d) => (db.sessions[d.id] = d.data().uid));
    else db[col] = snap.docs.map((d) => ({id: d.id, ...d.data()}));
  }
  return db;
}

export async function load(): Promise<any> {
  if (!cache) {
    cache = await readAll();
    if (!cache.users.length) {
      // First run on an empty Firestore project: write the demo data.
      const empty = {users: [], vehicles: [], services: [], models: [], sessions: {}};
      cache = empty;
      await save(seed());
    }
  }
  return structuredClone(cache);
}

export async function save(db: any) {
  if (!useFirestore()) {
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(db, null, 1));
    cache = structuredClone(db);
    return;
  }
  const batch = firestore().batch();
  let changes = 0;
  for (const col of COLLECTIONS) {
    const next = toDocs(db, col);
    const prev = toDocs(cache, col);
    for (const [id, data] of next) {
      if (JSON.stringify(data) !== JSON.stringify(prev.get(id))) {
        batch.set(firestore().collection(col).doc(id), data);
        changes++;
      }
    }
    for (const id of prev.keys()) {
      if (!next.has(id)) {
        batch.delete(firestore().collection(col).doc(id));
        changes++;
      }
    }
  }
  if (changes) await batch.commit();
  cache = structuredClone(db);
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

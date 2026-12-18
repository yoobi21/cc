import type {APIRoute} from 'astro';
import {getEnv, setEnv} from '../../lib/env';
import {firestoreEnabled} from '../../lib/firestore';
import {ALLP, check, hash, invalidate, load, save, storeStatus, tele} from '../../lib/db';
import {IAN_SIGNATURE} from '../../lib/signature';

export const prerender = false;

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json'}});
const fail = (code: string, status = 400) => json({error: code}, status);

const VIN = /^[A-HJ-NPR-Z0-9]{17}$/;
const VIN_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
const newId = () => crypto.randomUUID().slice(0, 8);
const randomHex = (bytes: number) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomVin = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(17)), (b) => VIN_CHARS[b % VIN_CHARS.length]).join('');
const publicUser = (u: any) => ({id: u.id, name: u.name, email: u.email, role: u.role, perms: u.perms});

const handle = async ({
  request,
  params,
  cookies,
  url,
  locals,
}: Parameters<APIRoute>[0]): Promise<Response> => {
  setEnv((locals as any).runtime?.env); // Cloudflare bindings (secrets) for this request
  // Never fall back silently to temporary memory: data would "disappear" between requests.
  if (!firestoreEnabled() && getEnv('DEMO_MEMORY_DB') !== '1') return fail('nodb', 503);
  const [area, id] = (params.r || '').split('/');
  const method = request.method;
  const body: any = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
  const token = cookies.get('sid')?.value;

  let db = await load(token);
  const me = db.users.find((u: any) => u.id === db.sessions[token || '']);

  // ---------- Authentication ----------
  if (area === 'auth') {
    if (id === 'me') return me ? json(publicUser(me)) : fail('auth', 401);
    if (id === 'logout') {
      if (token) {
        delete db.sessions[token];
        await save(db);
      }
      cookies.delete('sid', {path: '/'});
      return json({ok: 1});
    }

    let user: any;
    if (id === 'register') {
      if (!body.name || !/^\S+@\S+$/.test(body.email || '') || (body.password || '').length < 8)
        return fail('bad');
      const email = body.email.toLowerCase();
      if (db.users.some((x: any) => x.email === email)) return fail('exists');
      user = {
        id: newId(),
        name: String(body.name).slice(0, 80),
        email,
        pw: await hash(body.password),
        role: 'user',
        perms: ['vehicle:create', 'vehicle:edit', 'service:create'],
      };
      db.users.push(user);
      // Every new account starts with an active demo vehicle so the dashboard is alive right away.
      db.vehicles.push({
        id: newId(),
        owner: user.id,
        name: 'Porsche 911 Turbo S (Demo)',
        year: 2025,
        plate: `DEMO ${Math.floor(1000 + Math.random() * 9000)}`,
        vin: randomVin(),
        odo: 12000,
        status: 'active',
        h: [93, 91, 88, 86, 90],
        ...(db.models.some((m: any) => m.id === 'm1') ? {modelId: 'm1'} : {}),
      });
    } else {
      const find = () => db.users.find((x: any) => x.email === (body.email || '').toLowerCase());
      user = find();
      if (!user) {
        // The cached user list may be a few seconds old (another Worker instance): look again with fresh data.
        invalidate();
        db = await load(token);
        user = find();
      }
      if (!user || !(await check(body.password || '', user.pw))) return fail('auth', 401);
    }
    const sid = randomHex(24);
    db.sessions[sid] = user.id;
    await save(db);
    cookies.set('sid', sid, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      maxAge: 604800,
      secure: import.meta.env.PROD,
    });
    return json(publicUser(user));
  }

  if (!me) return fail('auth', 401);
  const isAdmin = me.role === 'admin';
  const can = (perm: string) => isAdmin || me.perms.includes(perm);
  const own = (vehicleId: string) =>
    db.vehicles.find((v: any) => v.id === vehicleId && (isAdmin || v.owner === me.id));

  // Admin lists must be current: skip the short-lived cache.
  if (isAdmin && method === 'GET' && (area === 'users' || area === 'vehicles')) {
    invalidate();
    db = await load(token);
  }

  // ---------- Vehicles ----------
  if (area === 'vehicles') {
    if (method === 'GET') {
      return json(
        db.vehicles
          .filter((v: any) => isAdmin || v.owner === me.id)
          .map((v: any) => ({...v, ownerName: db.users.find((u: any) => u.id === v.owner)?.name})),
      );
    }
    if (method === 'DELETE') {
      if (!can('vehicle:delete')) return fail('perm', 403);
      const v = own(id);
      if (!v) return fail('nf', 404);
      db.vehicles = db.vehicles.filter((x: any) => x !== v);
      db.services = db.services.filter((s: any) => s.vehicle !== id);
      await save(db);
      return json({ok: 1});
    }

    const plate = String(body.plate || '')
      .trim()
      .toUpperCase();
    const vin = String(body.vin || '')
      .trim()
      .toUpperCase();
    if (!body.name || !plate) return fail('bad');
    if (!VIN.test(vin)) return fail('vin');
    if (db.vehicles.some((v: any) => v.id !== id && (v.plate === plate || v.vin === vin))) return fail('dup');

    if (method === 'POST') {
      if (!can('vehicle:create')) return fail('perm', 403);
      const v = {
        id: newId(),
        owner: isAdmin && body.owner ? body.owner : me.id,
        name: body.name,
        year: +body.year || 2025,
        plate,
        vin,
        odo: +body.odo || 0,
        status: isAdmin && body.status ? body.status : 'pending',
        h: [95, 95, 95, 95, 95],
      };
      db.vehicles.push(v);
      await save(db);
      return json(v);
    }
    if (method === 'PUT') {
      if (!can('vehicle:edit')) return fail('perm', 403);
      const v = own(id);
      if (!v) return fail('nf', 404);
      Object.assign(v, {name: body.name, year: +body.year || v.year, plate, vin, odo: +body.odo || 0});
      if (isAdmin) {
        if (body.status) v.status = body.status;
        if (body.owner) v.owner = body.owner;
        if (Array.isArray(body.h) && body.h.length === 5)
          v.h = body.h.map((x: any) => Math.max(0, Math.min(100, +x || 0)));
        if (body.modelId !== undefined) v.modelId = body.modelId;
        if (body.photo !== undefined) {
          if (/^https:\/\/\S{3,490}$/.test(body.photo)) v.photo = body.photo;
          else delete v.photo; // empty or invalid clears the photo
        }
      }
      await save(db);
      return json(v);
    }
  }

  // ---------- Own account ----------
  if (area === 'profile') {
    if (method === 'GET') return json(publicUser(me));
    if (method === 'PUT') {
      const name = String(body.name || '')
        .trim()
        .slice(0, 80);
      if (!name) return fail('bad');
      me.name = name;
      await save(db);
      return json(publicUser(me));
    }
    if (method === 'DELETE') {
      if (isAdmin) return fail('perm', 403); // never remove an admin account by accident
      const mine = db.vehicles.filter((v: any) => v.owner === me.id).map((v: any) => v.id);
      db.users = db.users.filter((u: any) => u !== me);
      db.vehicles = db.vehicles.filter((v: any) => v.owner !== me.id);
      db.services = db.services.filter((s: any) => !mine.includes(s.vehicle));
      delete db.sessions[token || ''];
      await save(db);
      cookies.delete('sid', {path: '/'});
      return json({ok: 1});
    }
  }
  if (area === 'password' && method === 'POST') {
    if ((body.next || '').length < 8) return fail('bad');
    if (!(await check(body.current || '', me.pw))) return fail('badpw');
    me.pw = await hash(body.next);
    await save(db);
    return json({ok: 1});
  }
  if (area === 'status') {
    if (!isAdmin) return fail('perm', 403);
    return json(await storeStatus());
  }

  // ---------- Telemetry ----------
  if (area === 'telemetry') {
    const v = own(id);
    if (!v) return fail('nf', 404);
    if (v.status !== 'active') return fail('pending', 409);
    return json(tele(v));
  }

  // ---------- Services ----------
  if (area === 'services') {
    const vehicleId = url.searchParams.get('vehicle') || '';
    if (method === 'GET') {
      if (!own(vehicleId)) return fail('nf', 404);
      return json(db.services.filter((s: any) => s.vehicle === vehicleId));
    }
    if (method === 'POST') {
      if (!can('service:create')) return fail('perm', 403);
      const v = own(body.vehicle);
      if (!v || !body.component) return fail('bad');
      const service = {
        id: newId(),
        vehicle: body.vehicle,
        date: body.date,
        component: body.component,
        odo: +body.odo || 0,
        cost: +body.cost || 0,
        notes: body.notes || '',
      };
      db.services.push(service);
      // A replaced component starts again at 99% health.
      const i = ['battery', 'coolant', 'tire', 'brake', 'oil'].findIndex((x) =>
        body.component.toLowerCase().includes(x),
      );
      if (i >= 0) v.h[i] = 99;
      await save(db);
      return json(service);
    }
    if (method === 'DELETE') {
      const s = db.services.find((x: any) => x.id === id);
      if (!s || !own(s.vehicle)) return fail('nf', 404);
      if (!can('service:create')) return fail('perm', 403);
      db.services = db.services.filter((x: any) => x !== s);
      await save(db);
      return json({ok: 1});
    }
  }

  // ---------- Data for PDF documents (the PDFs themselves are built in the browser) ----------
  if (area === 'pdf-data') {
    const v = own(url.searchParams.get('vehicle') || '');
    if (!v) return fail('nf', 404);
    const owner = db.users.find((u: any) => u.id === v.owner);
    return json({
      owner: {name: owner?.name, email: owner?.email},
      vehicle: v,
      services: db.services
        .filter((s: any) => s.vehicle === v.id)
        .sort((a: any, b: any) => (a.date < b.date ? 1 : -1)),
      signature: url.searchParams.get('signature') ? IAN_SIGNATURE : undefined,
    });
  }

  // ---------- Dashboard layout (per user) ----------
  if (area === 'layout') {
    if (method === 'GET') return json(me.layout ?? null);
    const items = Array.isArray(body.layout) ? body.layout.slice(0, 30) : null;
    me.layout =
      items &&
      items.map((l: any) => ({i: String(l.i), x: +l.x || 0, y: +l.y || 0, w: +l.w || 1, h: +l.h || 1}));
    await save(db);
    return json({ok: 1});
  }

  // ---------- 3D models ----------
  if (area === 'models') {
    if (method === 'GET') return json(db.models);
    if (!isAdmin) return fail('perm', 403);
    if (method === 'DELETE') {
      db.models = db.models.filter((x: any) => x.id !== id);
      db.vehicles.forEach((v: any) => v.modelId === id && delete v.modelId);
      await save(db);
      return json({ok: 1});
    }
    const name = String(body.name || '').trim();
    const modelUrl = String(body.url || '').trim();
    // Must be an https link to a .glb/.gltf file (Firebase Storage download URLs qualify).
    if (!name || !/^https:\/\/.+\.(glb|gltf)(\?.*)?$/i.test(modelUrl)) return fail('bad');
    const model = {id: newId(), name, url: modelUrl};
    db.models.push(model);
    await save(db);
    return json(model);
  }

  // ---------- Users (admin) ----------
  if (area === 'users') {
    if (!isAdmin) return fail('perm', 403);
    if (method === 'GET') return json(db.users.map(publicUser));
    const user = db.users.find((x: any) => x.id === id);
    if (!user) return fail('nf', 404);
    if (method === 'PUT') {
      if (Array.isArray(body.perms)) user.perms = body.perms.filter((p: string) => ALLP.includes(p));
      if (body.role && user.id !== me.id) user.role = body.role;
      await save(db);
      return json(publicUser(user));
    }
    if (method === 'DELETE') {
      if (user.id === me.id) return fail('bad');
      db.users = db.users.filter((x: any) => x !== user);
      db.vehicles = db.vehicles.filter((v: any) => v.owner !== id);
      await save(db);
      return json({ok: 1});
    }
  }

  return fail('nf', 404);
};

export const ALL: APIRoute = async (context) => {
  try {
    return await handle(context);
  } catch (e) {
    console.error(e); // visible with `wrangler tail`
    return fail('server', 500);
  }
};

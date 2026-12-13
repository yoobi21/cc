import type {APIRoute} from 'astro';
import crypto from 'node:crypto';
import {invoicePdf, maintenancePdf, agreementPdf} from '../../lib/pdf';
import {load, save, hash, check, tele, ALLP} from '../../lib/db';
export const prerender = false;
const J = (d: any, s = 200) =>
  new Response(JSON.stringify(d), {status: s, headers: {'content-type': 'application/json'}});
const E = (e: string, s = 400) => J({error: e}, s);
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/,
  uid = () => crypto.randomUUID().slice(0, 8);
const pub = (u: any) => ({id: u.id, name: u.name, email: u.email, role: u.role, perms: u.perms});
export const ALL: APIRoute = async ({request, params, cookies, url}) => {
  const db = await load(),
    [a, id] = (params.r || '').split('/'),
    m = request.method;
  const b: any = m === 'GET' || m === 'DELETE' ? {} : await request.json().catch(() => ({}));
  const me = db.users.find((u: any) => u.id === db.sessions[cookies.get('sid')?.value || '']);
  if (a === 'auth') {
    if (id === 'me') return me ? J(pub(me)) : E('auth', 401);
    if (id === 'logout') {
      delete db.sessions[cookies.get('sid')?.value || ''];
      await save(db);
      cookies.delete('sid', {path: '/'});
      return J({ok: 1});
    }
    let u: any;
    if (id === 'register') {
      if (!b.name || !/^\S+@\S+$/.test(b.email || '') || (b.password || '').length < 8) return E('bad');
      if (db.users.some((x: any) => x.email === b.email.toLowerCase())) return E('exists');
      u = {
        id: uid(),
        name: b.name,
        email: b.email.toLowerCase(),
        pw: hash(b.password),
        role: 'user',
        perms: ['vehicle:create', 'vehicle:edit', 'service:create'],
      };
      db.users.push(u);
    } else {
      u = db.users.find((x: any) => x.email === (b.email || '').toLowerCase());
      if (!u || !check(b.password || '', u.pw)) return E('auth', 401);
    }
    const tok = crypto.randomBytes(24).toString('hex');
    db.sessions[tok] = u.id;
    await save(db);
    cookies.set('sid', tok, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      maxAge: 604800,
      secure: import.meta.env.PROD && process.env.INSECURE_COOKIES !== '1',
    });
    return J(pub(u));
  }
  if (!me) return E('auth', 401);
  const adm = me.role === 'admin',
    can = (p: string) => adm || me.perms.includes(p);
  const own = (vid: string) => db.vehicles.find((v: any) => v.id === vid && (adm || v.owner === me.id));
  if (a === 'vehicles') {
    if (m === 'GET')
      return J(
        db.vehicles
          .filter((v: any) => adm || v.owner === me.id)
          .map((v: any) => ({
            ...v,
            ownerName: db.users.find((u: any) => u.id === v.owner)?.name,
          })),
      );
    if (m === 'DELETE') {
      if (!can('vehicle:delete')) return E('perm', 403);
      const v = own(id);
      if (!v) return E('nf', 404);
      db.vehicles = db.vehicles.filter((x: any) => x !== v);
      db.services = db.services.filter((s: any) => s.vehicle !== id);
      await save(db);
      return J({ok: 1});
    }
    const plate = String(b.plate || '')
        .trim()
        .toUpperCase(),
      vin = String(b.vin || '')
        .trim()
        .toUpperCase();
    if (!b.name || !plate) return E('bad');
    if (!VIN.test(vin)) return E('vin');
    if (db.vehicles.some((v: any) => v.id !== id && (v.plate === plate || v.vin === vin))) return E('dup');
    if (m === 'POST') {
      if (!can('vehicle:create')) return E('perm', 403);
      const v = {
        id: uid(),
        owner: adm && b.owner ? b.owner : me.id,
        name: b.name,
        year: +b.year || 2025,
        plate,
        vin,
        odo: +b.odo || 0,
        status: adm && b.status ? b.status : 'pending',
        h: [95, 95, 95, 95, 95],
      };
      db.vehicles.push(v);
      await save(db);
      return J(v);
    }
    if (m === 'PUT') {
      if (!can('vehicle:edit')) return E('perm', 403);
      const v = own(id);
      if (!v) return E('nf', 404);
      Object.assign(v, {name: b.name, year: +b.year || v.year, plate, vin, odo: +b.odo || 0});
      if (adm) {
        if (b.status) v.status = b.status;
        if (b.modelId !== undefined) v.modelId = b.modelId;
        if (b.photo !== undefined) {
          if (/^https:\/\/\S{3,490}$/.test(b.photo)) v.photo = b.photo;
          else delete v.photo; // empty or invalid clears the photo
        }
        if (b.owner) v.owner = b.owner;
        if (Array.isArray(b.h) && b.h.length === 5)
          v.h = b.h.map((x: any) => Math.max(0, Math.min(100, +x || 0)));
      }
      await save(db);
      return J(v);
    }
  }
  if (a === 'telemetry') {
    const v = own(id);
    if (!v) return E('nf', 404);
    if (v.status !== 'active') return E('pending', 409);
    return J(tele(v));
  }
  if (a === 'services') {
    const q = url.searchParams.get('vehicle') || '';
    if (m === 'GET') {
      if (!own(q)) return E('nf', 404);
      return J(db.services.filter((s: any) => s.vehicle === q));
    }
    if (m === 'POST') {
      if (!can('service:create')) return E('perm', 403);
      const v = own(b.vehicle);
      if (!v || !b.component) return E('bad');
      const s = {
        id: uid(),
        vehicle: b.vehicle,
        date: b.date,
        component: b.component,
        odo: +b.odo || 0,
        cost: +b.cost || 0,
        notes: b.notes || '',
      };
      db.services.push(s);
      const i = ['battery', 'coolant', 'tire', 'brake', 'oil'].findIndex((x) =>
        b.component.toLowerCase().includes(x),
      );
      if (i >= 0) v.h[i] = 99;
      await save(db);
      return J(s);
    }
    if (m === 'DELETE') {
      const s = db.services.find((x: any) => x.id === id);
      if (!s || !own(s.vehicle)) return E('nf', 404);
      if (!can('service:create')) return E('perm', 403);
      db.services = db.services.filter((x: any) => x !== s);
      await save(db);
      return J({ok: 1});
    }
  }
  if (a === 'pdf') {
    const vehicle = own(url.searchParams.get('vehicle') || '');
    if (!vehicle) return E('nf', 404);
    const ctx = {
      owner: db.users.find((u: any) => u.id === vehicle.owner),
      vehicle,
      services: db.services
        .filter((s: any) => s.vehicle === vehicle.id)
        .sort((x: any, y: any) => (x.date < y.date ? 1 : -1)),
    };
    const builders: Record<string, () => Promise<{name: string; bytes: Uint8Array}>> = {
      invoice: () => invoicePdf({...ctx, period: url.searchParams.get('period') || 'all'}),
      maintenance: () => maintenancePdf(ctx),
      agreement: () => agreementPdf(ctx),
    };
    if (!builders[id]) return E('nf', 404);
    const file = await builders[id]();
    return new Response(file.bytes as unknown as BodyInit, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${file.name}"`,
        'cache-control': 'no-store',
      },
    });
  }
  if (a === 'layout') {
    if (m === 'GET') return J(me.layout ?? null);
    const items = Array.isArray(b.layout) ? b.layout.slice(0, 30) : null;
    me.layout =
      items &&
      items.map((l: any) => ({i: String(l.i), x: +l.x || 0, y: +l.y || 0, w: +l.w || 1, h: +l.h || 1}));
    await save(db);
    return J({ok: 1});
  }
  if (a === 'models') {
    if (m === 'GET') return J(db.models);
    if (!adm) return E('perm', 403);
    if (m === 'DELETE') {
      db.models = db.models.filter((x: any) => x.id !== id);
      db.vehicles.forEach((v: any) => v.modelId === id && delete v.modelId);
      await save(db);
      return J({ok: 1});
    }
    const name = String(b.name || '').trim();
    const url = String(b.url || '').trim();
    // Must be an https link to a .glb/.gltf file (Firebase Storage download URLs qualify).
    if (!name || !/^https:\/\/.+\.(glb|gltf)(\?.*)?$/i.test(url)) return E('bad');
    const model = {id: uid(), name, url};
    db.models.push(model);
    await save(db);
    return J(model);
  }
  if (a === 'users') {
    if (!adm) return E('perm', 403);
    if (m === 'GET') return J(db.users.map(pub));
    const u = db.users.find((x: any) => x.id === id);
    if (!u) return E('nf', 404);
    if (m === 'PUT') {
      if (Array.isArray(b.perms)) u.perms = b.perms.filter((p: string) => ALLP.includes(p));
      if (b.role && u.id !== me.id) u.role = b.role;
      await save(db);
      return J(pub(u));
    }
    if (m === 'DELETE') {
      if (u.id === me.id) return E('bad');
      db.users = db.users.filter((x: any) => x !== u);
      db.vehicles = db.vehicles.filter((v: any) => v.owner !== id);
      await save(db);
      return J({ok: 1});
    }
  }
  return E('nf', 404);
};

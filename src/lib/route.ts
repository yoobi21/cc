import {loadGoogle} from './google';

// Route planning: road geometry (OSRM) + elevation (Open-Meteo), both free and key-less.
// If either service is unreachable, an estimated route is built from the places' altitudes instead.

export type Place = {id: string; name: string; lat: number; lon: number; alt?: number};
export type Route = {
  points: {lat: number; lon: number; ele: number}[];
  km: number;
  ascent: number; // total metres climbed
  descent: number; // total metres descended
  maxGrade: number; // steepest slope, %
  grades: number[]; // slope (%) of each segment; positive = uphill
  bearings: number[]; // driving direction (degrees) of each segment
  live: boolean; // true = real road + elevation data
};

export const PLACES: Place[] = [
  {id: 'jkt', name: 'Jakarta · Sudirman', lat: -6.2146, lon: 106.8227, alt: 8},
  {id: 'bsd', name: 'BSD City', lat: -6.301, lon: 106.653, alt: 30},
  {id: 'bgr', name: 'Bogor', lat: -6.595, lon: 106.8166, alt: 265},
  {id: 'pnc', name: 'Puncak Pass', lat: -6.7013, lon: 106.9993, alt: 1450},
  {id: 'bdg', name: 'Bandung', lat: -6.9147, lon: 107.6098, alt: 768},
  {id: 'lbg', name: 'Lembang', lat: -6.812, lon: 107.618, alt: 1250},
  {id: 'crb', name: 'Cirebon', lat: -6.7063, lon: 108.557, alt: 5},
  {id: 'yog', name: 'Yogyakarta', lat: -7.7956, lon: 110.3695, alt: 114},
];

type LL = {lat: number; lon: number};
const SAMPLES = 80;
const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function distanceKm(a: LL, b: LL) {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function bearing(a: LL, b: LL) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const smooth = (xs: number[], w: number) =>
  xs.map((_, i) => {
    const part = xs.slice(Math.max(0, i - w), i + w + 1);
    return part.reduce((a, b) => a + b, 0) / part.length;
  });

async function getJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// Picks SAMPLES points spaced evenly along the road geometry.
function resample(coords: [number, number][]): LL[] {
  const pts = coords.map(([lon, lat]) => ({lat, lon}));
  const cumulative = [0];
  for (let i = 1; i < pts.length; i++) cumulative.push(cumulative[i - 1] + distanceKm(pts[i - 1], pts[i]));
  const total = cumulative[cumulative.length - 1];
  const out: LL[] = [];
  let seg = 1;
  for (let k = 0; k < SAMPLES; k++) {
    const target = (total * k) / (SAMPLES - 1);
    while (seg < pts.length - 1 && cumulative[seg] < target) seg++;
    const span = cumulative[seg] - cumulative[seg - 1] || 1;
    const f = clamp((target - cumulative[seg - 1]) / span, 0, 1);
    out.push({
      lat: pts[seg - 1].lat + (pts[seg].lat - pts[seg - 1].lat) * f,
      lon: pts[seg - 1].lon + (pts[seg].lon - pts[seg - 1].lon) * f,
    });
  }
  return out;
}

// Offline fallback: a gently bending line between the two places.
function estimatedGeometry(a: Place, b: Place): [number, number][] {
  return Array.from({length: 24}, (_, i) => {
    const s = i / 23;
    const bend = Math.sin(s * Math.PI * 3) * s * (1 - s) * 0.12;
    return [a.lon + (b.lon - a.lon) * s + bend, a.lat + (b.lat - a.lat) * s + bend * 0.5];
  });
}

const estimatedElevation = (a: Place, b: Place, n: number) =>
  Array.from({length: n}, (_, i) => {
    const s = i / (n - 1);
    const from = a.alt ?? 0;
    return from + ((b.alt ?? 0) - from) * s + 30 * Math.sin(s * Math.PI * 6);
  });

// Road geometry from Google (Routes library). Throws when no key or the API is not enabled.
async function googleGeometry(a: LL, b: LL): Promise<[number, number][]> {
  const g = await loadGoogle();
  const {Route} = await g.maps.importLibrary('routes');
  const {routes} = await Route.computeRoutes({
    origin: {lat: a.lat, lng: a.lon},
    destination: {lat: b.lat, lng: b.lon},
    travelMode: 'DRIVING',
    fields: ['path'],
  });
  const num = (v: any) => (typeof v === 'function' ? v() : v);
  return routes[0].path.map((p: any) => [num(p.lng), num(p.lat)]);
}

async function googleElevation(pts: LL[]): Promise<number[]> {
  const g = await loadGoogle();
  const {ElevationService} = await g.maps.importLibrary('elevation');
  const res = await new ElevationService().getElevationForLocations({
    locations: pts.map((p) => ({lat: p.lat, lng: p.lon})),
  });
  return res.results.map((r: any) => r.elevation);
}

export async function buildRoute(a: Place, b: Place): Promise<Route> {
  let live = true;

  // 1) road geometry: Google → OSRM → straight-line estimate
  let coords: [number, number][];
  try {
    coords = await googleGeometry(a, b);
  } catch {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`;
      coords = (await getJson(url)).routes[0].geometry.coordinates;
    } catch {
      live = false;
      coords = estimatedGeometry(a, b);
    }
  }
  const pts = resample(coords);

  // 2) elevation: Google → Open-Meteo → estimate
  let elevation: number[];
  try {
    if (!live) throw new Error('offline');
    try {
      elevation = smooth(await googleElevation(pts), 1);
    } catch {
      const lats = pts.map((p) => p.lat.toFixed(5));
      const lons = pts.map((p) => p.lon.toFixed(5));
      elevation = smooth(
        (await getJson(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`))
          .elevation,
        1,
      );
    }
  } catch {
    live = false;
    elevation = estimatedElevation(a, b, pts.length);
  }

  const gaps = pts.slice(1).map((p, i) => Math.max(distanceKm(pts[i], p), 0.001));
  const grades = smooth(
    gaps.map((gap, i) => clamp(((elevation[i + 1] - elevation[i]) / (gap * 1000)) * 100, -12, 12)),
    1,
  );
  const rises = elevation.slice(1).map((e, i) => e - elevation[i]);

  return {
    points: pts.map((p, i) => ({...p, ele: elevation[i]})),
    km: gaps.reduce((x, y) => x + y, 0),
    ascent: rises.filter((r) => r > 0).reduce((x, y) => x + y, 0),
    descent: -rises.filter((r) => r < 0).reduce((x, y) => x + y, 0),
    maxGrade: Math.max(...grades.map(Math.abs)),
    grades,
    bearings: pts.slice(1).map((p, i) => bearing(pts[i], p)),
    live,
  };
}

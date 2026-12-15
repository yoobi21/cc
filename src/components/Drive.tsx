import {useEffect, useRef, useState} from 'react';
import {t} from '../lib/i18n';
import {hasGoogle} from '../lib/google';
import {PLACES, buildRoute, type Place, type Route} from '../lib/route';
import {drawScene, makeTraffic, type SceneState} from '../lib/scene';
import {RouteMap} from './RouteMap';

const DURATION = 40; // seconds a whole trip takes in the simulation
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// Builds the scene state for a given progress (0…1) along the route.
function sceneAt(route: Route, p: number, extra: Pick<SceneState, 'speed' | 'travel' | 'cars'>): SceneState {
  const last = route.grades.length - 1;
  const i = clamp(Math.floor(p * route.grades.length), 0, last);
  const ahead = route.bearings[Math.min(i + 3, last)];
  const turn = ((ahead - route.bearings[i] + 540) % 360) - 180; // signed degrees, -180…180
  return {
    ...extra,
    grade: route.grades[i],
    curve: clamp(turn / 40, -1, 1) * 0.8,
    heading: route.bearings[i],
    elevation: route.points[Math.min(i, route.points.length - 1)].ele,
    remainingKm: route.km * (1 - p),
  };
}

// Fuel use in litres per 100 km: grows with engine load, climbs and high speed; drops on descents.
const consumption = (speed: number, grade: number, load: number) =>
  clamp(
    6.5 +
      load * 0.07 +
      Math.max(0, grade) * 0.8 -
      Math.max(0, -grade) * 0.45 +
      Math.max(0, speed - 100) * 0.06,
    2.5,
    25,
  );

function Profile({route, progress}: {route: Route; progress: number}) {
  const eles = route.points.map((p) => p.ele);
  const lo = Math.min(...eles);
  const span = Math.max(...eles) - lo || 1;
  const xy = eles.map((e, i) => `${(i / (eles.length - 1)) * 600},${84 - ((e - lo) / span) * 70}`);
  return (
    <svg
      viewBox="0 0 600 90"
      width="100%"
      height="110"
      preserveAspectRatio="none"
      role="img"
      aria-label={t('profile')}
    >
      <polygon points={`0,90 ${xy.join(' ')} 600,90`} fill="var(--gd)" opacity=".16" />
      <polyline
        points={xy.join(' ')}
        fill="none"
        stroke="var(--gd)"
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={progress * 600}
        x2={progress * 600}
        y1="0"
        y2="90"
        stroke="var(--tx)"
        strokeDasharray="3 3"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const Stat = ({label, value, sub}: {label: string; value: string; sub?: string}) => (
  <div className="glass">
    <div className="cap">{label}</div>
    <div className="big">{value}</div>
    {sub && <div className="mu">{sub}</div>}
  </div>
);

export default function Drive({v}: any) {
  const [from, setFrom] = useState('jkt');
  const [to, setTo] = useState('bdg');
  const [custom, setCustom] = useState<{start?: Place; end?: Place}>({}); // points picked on the Google map
  const [route, setRoute] = useState<Route | null>(null);
  const [planning, setPlanning] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [live, setLive] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useRef({w: 900, h: 460, s: 1});
  const isRunning = useRef(false);
  const raf = useRef(0);

  const stop = () => {
    cancelAnimationFrame(raf.current);
    isRunning.current = false;
    setRunning(false);
  };
  useEffect(() => stop, []);
  useEffect(() => {
    stop();
    setSummary(null);
    setLive(null);
  }, [v?.id]);
  useEffect(() => setCustom({}), [from, to]);

  const paint = (state: SceneState) => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const {w, h, s} = size.current;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    drawScene(ctx, w / s, h / s, state);
  };

  // The canvas fills the available width and keeps a sensible aspect ratio.
  useEffect(() => {
    const box = wrap.current;
    const c = canvas.current;
    if (!box || !c || !route) return;
    const fit = () => {
      const w = Math.round(box.clientWidth);
      const scale = clamp(w / 800, 0.55, 1); // narrow screens draw the same scene, scaled down
      const h = clamp(Math.round(w * (w < 640 ? 0.85 : 0.46)), 260, 680);
      const dpr = window.devicePixelRatio || 1;
      size.current = {w, h, s: scale};
      c.width = w * dpr;
      c.height = h * dpr;
      c.style.height = h + 'px';
      if (!isRunning.current) paint(sceneAt(route, 0, {speed: 0, travel: 0, cars: makeTraffic()}));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [route]);

  if (!v) return <p className="mu">{t('none')}</p>;
  if (v.status !== 'active') {
    return (
      <div className="glass">
        <h2>{t('pending')}</h2>
        <p className="mu">{t('pmsg')}</p>
      </div>
    );
  }
  const [bat, coolHealth, tire, brake, oil] = v.h;
  const same = !custom.start && !custom.end && from === to;
  const find = (id: string) => PLACES.find((p) => p.id === id)!;

  const plan = async () => {
    stop();
    setPlanning(true);
    setSummary(null);
    setProgress(0);
    setLive(null);
    setRoute(await buildRoute(custom.start ?? find(from), custom.end ?? find(to)));
    setPlanning(false);
  };

  const start = () => {
    const r = route!;
    const cars = makeTraffic();
    const peak = {load: 0, temp: 0, brake: 0};
    const trip = {fuel: 0, brake: 0, tire: 0, oil: 0, minBat: 99, hours: 0}; // brake/tire/oil in % of component life
    let p = 0,
      speed = 0,
      travel = 0,
      temp = 82,
      brakeTemp = 80,
      last = performance.now();
    isRunning.current = true;
    setRunning(true);
    setSummary(null);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sc = sceneAt(r, p, {speed, travel, cars});

      // Speed follows the road: slower uphill and in tight curves.
      const target = clamp(
        95 - Math.max(0, sc.grade) * 5 + Math.max(0, -sc.grade) * 1.5 - Math.abs(sc.curve) * 30,
        35,
        115,
      );
      speed += (target - speed) * Math.min(1, dt * 1.5);
      const dp = ((speed / 80) * dt) / DURATION;
      p = Math.min(1, p + dp);
      travel += speed * dt * 0.012;
      const km = r.km * dp; // real kilometres covered in this step

      // Engine load climbs with the slope; coolant lags behind it; brakes heat up on long descents.
      const load = clamp(22 + sc.grade * 7 + speed * 0.28, 5, 100);
      temp += (80 + load * 0.32 + (100 - coolHealth) * 0.3 - temp) * dt * 0.4;
      brakeTemp += (Math.max(0, -sc.grade - 1.5) * speed * 0.2 - (brakeTemp - 80) * 0.25) * dt;
      Object.assign(peak, {
        load: Math.max(peak.load, load),
        temp: Math.max(peak.temp, temp),
        brake: Math.max(peak.brake, brakeTemp),
      });

      // Consumption and wear for this step.
      trip.fuel += (consumption(speed, sc.grade, load) / 100) * km;
      trip.brake += (0.002 + Math.max(0, brakeTemp - 150) * 0.00002) * km; // hot brakes wear much faster
      trip.tire += 0.0025 * (1 + Math.abs(sc.curve) * 0.6) * km;
      trip.oil += 0.01 * (1 + load / 100) * km;
      trip.minBat = Math.min(trip.minBat, 12.7 - (100 - bat) * 0.02 - load / 400);
      trip.hours += km / Math.max(speed, 20);

      for (const car of cars) {
        car.z -= (speed - car.v) * dt * 0.02;
        if (car.z < 0.8) Object.assign(car, {z: 14, lane: Math.floor(Math.random() * 3) - 1});
        if (car.z > 14) car.z = 1;
      }

      paint({...sc, speed, travel});
      setProgress(p);
      setLive({speed, grade: sc.grade, load, temp, brakeTemp});

      if (p < 1) {
        raf.current = requestAnimationFrame(step);
        return;
      }
      isRunning.current = false;
      setRunning(false);
      const issues = [
        (peak.temp > 105 || coolHealth < 70) && 'i_cool',
        peak.load > 85 && 'i_climb',
        peak.brake > 280 && 'i_descend',
        brake < 70 && 'i_brake',
        bat < 70 && 'i_bat',
        tire < 70 && 'i_tire',
        oil < 70 && 'i_oil',
      ].filter(Boolean) as string[];
      setSummary({
        ...peak,
        issues,
        km: r.km,
        fuel: trip.fuel,
        avg: (trip.fuel / r.km) * 100,
        co2: trip.fuel * 2.31, // kg CO₂ per litre of petrol
        hours: trip.hours,
        brakePct: trip.brake,
        tirePct: trip.tire,
        oilPct: trip.oil,
        minBat: trip.minBat,
        stress: Math.min(
          99,
          Math.round(peak.load * 0.5 + (peak.brake - 80) / 8 + (100 - brake) / 4 + (100 - oil) / 6),
        ),
        after: [
          ['brake', brake, trip.brake],
          ['tire', tire, trip.tire],
          ['oil', oil, trip.oil],
        ],
      });
    };
    raf.current = requestAnimationFrame(step);
  };

  const s = summary;
  const hm = (h: number) => `${Math.floor(h)}${t('s_h')} ${Math.round((h % 1) * 60)}${t('s_m')}`;

  return (
    <>
      <div className="glass">
        <div className="cap gd">
          {v.name} · {v.plate}
        </div>
        <h2>{t('drive')}</h2>
        <p className="mu" style={{margin: '4px 0 14px'}}>
          {t('dtext')}
        </p>
        <div className="row" style={{alignItems: 'flex-end'}}>
          {[
            [t('from'), from, setFrom],
            [t('to'), to, setTo],
          ].map(([label, value, set]: any) => (
            <label key={label} style={{flex: 1, minWidth: 200, margin: 0}}>
              <span className="cap">{label}</span>
              <select value={value} disabled={running} onChange={(e) => set(e.target.value)}>
                {PLACES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button className="btn g" disabled={planning || running || same} onClick={plan}>
            {planning ? t('planning') : t('plan')}
          </button>
        </div>
        {same && <p className="cr">{t('samep')}</p>}
      </div>

      {hasGoogle ? (
        <RouteMap
          start={custom.start ?? find(from)}
          end={custom.end ?? find(to)}
          route={route}
          onPick={(kind, p) =>
            setCustom((c) => ({...c, [kind]: {id: kind, name: kind === 'start' ? 'A' : 'B', ...p}}))
          }
        />
      ) : (
        <p className="mu" style={{marginTop: 12}}>
          {t('gnokey')}
        </p>
      )}

      {route && (
        <>
          <div className="grid compact" style={{marginTop: 18}}>
            <Stat label={t('dist')} value={route.km.toFixed(1) + ' km'} />
            <Stat label={t('ascent')} value={'▲ ' + Math.round(route.ascent) + ' m'} />
            <Stat label={t('descent')} value={'▼ ' + Math.round(route.descent) + ' m'} />
            <Stat label={t('maxgrade')} value={route.maxGrade.toFixed(1) + '%'} />
          </div>
          <div className="glass" style={{marginTop: 18}}>
            <div className="row">
              <span className="cap">{t('profile')}</span>
              <span className={'pill ' + (route.live ? 'ok' : 'wn')}>{t(route.live ? 'rlive' : 'rest')}</span>
            </div>
            <Profile route={route} progress={progress} />
          </div>
          <div className="glass" style={{marginTop: 18}}>
            <div ref={wrap}>
              <canvas ref={canvas} style={{width: '100%', borderRadius: 14, display: 'block'}} />
            </div>
            <div className="row" style={{marginTop: 14}}>
              <span className="mu">{t('mhint2')}</span>
              <button className="btn" disabled={running} onClick={start}>
                {running ? Math.round(progress * 100) + '%' : summary ? t('again') : t('start')}
              </button>
            </div>
            <div className="grid compact" style={{marginTop: 14}}>
              <Stat label={t('d_speed')} value={live ? live.speed.toFixed(0) + ' km/h' : '—'} />
              <Stat label={t('grade')} value={live ? live.grade.toFixed(1) + '%' : '—'} />
              <Stat label={t('d_load')} value={live ? live.load.toFixed(0) + '%' : '—'} />
              <Stat label={t('d_cool')} value={live ? live.temp.toFixed(0) + ' °C' : '—'} />
              <Stat label={t('d_brake')} value={live ? live.brakeTemp.toFixed(0) + ' °C' : '—'} />
            </div>
          </div>
        </>
      )}

      {s && (
        <div className="glass" style={{marginTop: 18, borderColor: 'var(--gd)'}}>
          <div className="cap gd">{t('dsum')}</div>
          <h2>{s.issues.length ? t('issues') : t('noissue')}</h2>
          <p className="mu">{t('s_note')}</p>
          <div className="grid compact" style={{marginTop: 14}}>
            <Stat
              label={t('s_fuel')}
              value={s.fuel.toFixed(1) + ' L'}
              sub={`${s.avg.toFixed(1)} L/100 km · ${s.km.toFixed(0)} km`}
            />
            <Stat label={t('s_co2')} value={s.co2.toFixed(1) + ' kg'} sub={`${t('s_time')} ${hm(s.hours)}`} />
            <Stat
              label={t('s_brake')}
              value={s.brakePct.toFixed(2) + '%'}
              sub={`≈ ${(s.brakePct * 0.12).toFixed(2)} mm · ${t('s_peak')} ${s.brake.toFixed(0)} °C`}
            />
            <Stat
              label={t('s_tire')}
              value={s.tirePct.toFixed(2) + '%'}
              sub={`≈ ${(s.tirePct * 0.08).toFixed(2)} mm`}
            />
            <Stat
              label={t('s_oil')}
              value={s.oilPct.toFixed(2) + '%'}
              sub={`≈ ${((s.oilPct / 100) * 10000).toFixed(0)} km`}
            />
            <Stat
              label={t('s_cool')}
              value={s.temp.toFixed(0) + ' °C'}
              sub={`${t('s_load')} ${s.load.toFixed(0)}%`}
            />
            <Stat label={t('s_bat')} value={s.minBat.toFixed(2) + ' V'} />
            <Stat label={t('d_stress')} value={s.stress + '/100'} />
          </div>
          <h3 style={{margin: '22px 0 12px', fontSize: 22}}>{t('s_after')}</h3>
          <div className="grid">
            {s.after.map(([key, before, used]: [string, number, number]) => {
              const after = Math.max(0, before - used);
              return (
                <div key={key}>
                  <div className="row">
                    <span>{t(key === 'oil' ? 'mc_oil' : key === 'tire' ? 'mc_tire' : 'mc_brake')}</span>
                    <span className="gd">
                      {before}% → {after.toFixed(1)}%
                    </span>
                  </div>
                  <div
                    className={'bar ' + (after >= 70 ? 'ok' : after >= 40 ? 'wn' : 'cr')}
                    style={{marginTop: 8}}
                  >
                    <b style={{width: after + '%'}} />
                  </div>
                </div>
              );
            })}
          </div>
          {s.issues.map((i: string) => (
            <div key={i} style={{marginTop: 10}}>
              <span className="wn">●</span> {t(i)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

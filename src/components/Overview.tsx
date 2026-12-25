import {useState} from 'react';
import {Responsive, WidthProvider, type Layout} from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import {Ring} from './HealthRing';
import {ModelViewer} from './ModelViewer';
import {statusOf, healthScore} from '../lib/utils';
import {forecast, fmtDate} from '../lib/maintenance';
import {useTelemetry} from '../hooks/useTelemetry';
import {useModels} from '../hooks/useModels';
import {useLayout} from '../hooks/useLayout';
import {t} from '../lib/i18n';

const Grid = WidthProvider(Responsive);

// Six-dot "grip" icon shown on every widget while editing the layout.
const GripIcon = () => (
  <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">
    {[3, 9, 15].flatMap((y) => [3, 11].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" />))}
  </svg>
);

// Positions are in a 10-column grid (x, y, w, h). Users can rearrange and resize every widget.
const DEFAULT_LAYOUT: Layout[] = [
  {i: 'showcase', x: 0, y: 0, w: 10, h: 11, minW: 4, minH: 6},
  {i: 'hero', x: 0, y: 11, w: 6, h: 6, minW: 3, minH: 5},
  {i: 'reminder', x: 6, y: 11, w: 4, h: 6, minW: 2, minH: 4},
  {i: 'bat', x: 0, y: 17, w: 2, h: 4, minW: 2, minH: 3},
  {i: 'cool', x: 2, y: 17, w: 2, h: 4, minW: 2, minH: 3},
  {i: 'tire', x: 4, y: 17, w: 2, h: 4, minW: 2, minH: 3},
  {i: 'brake', x: 6, y: 17, w: 2, h: 4, minW: 2, minH: 3},
  {i: 'oil', x: 8, y: 17, w: 2, h: 4, minW: 2, minH: 3},
  {i: 'map', x: 0, y: 21, w: 5, h: 8, minW: 3, minH: 5},
  {i: 'alerts', x: 5, y: 21, w: 5, h: 8, minW: 3, minH: 4},
];

// Tablet (6 columns) and phone (2 columns) layouts. They are fixed: dragging is only offered on large screens.
const LAYOUT_MD: Layout[] = [
  {i: 'showcase', x: 0, y: 0, w: 6, h: 10},
  {i: 'hero', x: 0, y: 10, w: 6, h: 6},
  {i: 'reminder', x: 0, y: 16, w: 6, h: 5},
  {i: 'bat', x: 0, y: 21, w: 2, h: 4},
  {i: 'cool', x: 2, y: 21, w: 2, h: 4},
  {i: 'tire', x: 4, y: 21, w: 2, h: 4},
  {i: 'brake', x: 0, y: 25, w: 3, h: 4},
  {i: 'oil', x: 3, y: 25, w: 3, h: 4},
  {i: 'map', x: 0, y: 29, w: 3, h: 8},
  {i: 'alerts', x: 3, y: 29, w: 3, h: 8},
];
const LAYOUT_XS: Layout[] = [
  {i: 'showcase', x: 0, y: 0, w: 2, h: 9},
  {i: 'hero', x: 0, y: 9, w: 2, h: 9},
  {i: 'reminder', x: 0, y: 18, w: 2, h: 6},
  {i: 'bat', x: 0, y: 24, w: 1, h: 4},
  {i: 'cool', x: 1, y: 24, w: 1, h: 4},
  {i: 'tire', x: 0, y: 28, w: 1, h: 4},
  {i: 'brake', x: 1, y: 28, w: 1, h: 4},
  {i: 'oil', x: 0, y: 32, w: 2, h: 4},
  {i: 'map', x: 0, y: 36, w: 2, h: 7},
  {i: 'alerts', x: 0, y: 43, w: 2, h: 6},
];

// Component order matches the `h` (health) array stored on each vehicle.
const COMPONENTS = [
  {key: 'bat', unit: 'V', decimals: 2},
  {key: 'cool', unit: '°C', decimals: 0},
  {key: 'tire', unit: 'psi', decimals: 1},
  {key: 'brake', unit: '%', decimals: 0},
  {key: 'oil', unit: 'psi', decimals: 1},
];

const label = (s: number) => (s >= 90 ? 'excellent' : s >= 75 ? 'good' : s >= 50 ? 'needs' : 'critical');

// Deterministic pseudo-position so each vehicle has a stable pin (no real GPS in this demo).
const pinFor = (id: string) => {
  const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {x: 20 + ((n * 7) % 60), y: 18 + ((n * 13) % 36)};
};

function Map({id}: {id: string}) {
  const {x, y} = pinFor(id);
  return (
    <svg
      viewBox="0 0 100 70"
      width="100%"
      height="100%"
      role="img"
      aria-label="map"
      style={{borderRadius: 14, background: 'var(--sf2)'}}
    >
      <g fill="none" stroke="var(--bd)" strokeWidth=".8">
        <path d="M0 50 C30 40 50 60 100 30" />
        <path d="M20 0 C30 30 60 40 70 70" />
        <path d="M0 15 L100 25" />
        <path d="M85 0 C70 20 80 50 100 60" />
      </g>
      <circle cx={x} cy={y} r="7" fill="var(--gd)" opacity=".18">
        <animate attributeName="r" values="3;10;3" dur="3s" repeatCount="indefinite" />
      </circle>
      <circle cx={x} cy={y} r="2.2" fill="var(--gd)" />
    </svg>
  );
}

export function Overview({v, go}: any) {
  const {d} = useTelemetry(v);
  const models = useModels();
  const {layout, setLayout, editing, setEditing, save, reset} = useLayout(DEFAULT_LAYOUT);
  const [mode, setMode] = useState<'3d' | 'photo' | null>(null);

  if (!v) return <p className="mu">{t('none')}</p>;
  if (v.status !== 'active') {
    return (
      <div className="glass">
        <h2>{t('pending')}</h2>
        <p className="mu">{t('pmsg')}</p>
      </div>
    );
  }

  const total = healthScore(v);
  const live = d?.live;
  const model = models.find((m: any) => m.id === v.modelId) ?? models[0];
  const view = mode ?? (model ? '3d' : 'photo');
  const upcoming = forecast(v).slice(0, 3);

  // Alerts come from real component health, followed by two informational events.
  const alerts = [
    ...COMPONENTS.map((c, i) => ({c, h: v.h[i]}))
      .filter(({h}) => h < 70)
      .map(({c, h}) => ({
        text: `${t(c.key)} ${t(h < 40 ? 'a_critical' : 'a_attention')}`,
        time: t('t_now'),
        tone: statusOf(h)[1],
      })),
    {text: t('a_trip'), time: t('t_2h'), tone: 'ok'},
    {text: t('a_sync'), time: t('t_yday'), tone: 'ok'},
  ];

  // Every widget fills its grid cell; while editing it also shows a drag handle.
  const card = (children: any, style: any = {}) => (
    <div
      className="glass"
      style={{
        height: '100%',
        overflow: 'auto',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        paddingRight: editing ? 56 : undefined,
        ...style,
      }}
    >
      {editing && (
        <span className="drag-handle" title={t('dragmove')} aria-label={t('dragmove')}>
          <GripIcon />
        </span>
      )}
      {children}
    </div>
  );

  const widgets: Record<string, any> = {
    // The owner's car: 3D model or photo, whichever is available.
    showcase: card(
      <div
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          borderRadius: 14,
          overflow: 'hidden',
          background: 'var(--sf2)',
        }}
      >
        {view === 'photo' && v.photo ? (
          <img src={v.photo} alt={v.name} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
        ) : model && view === '3d' ? (
          <ModelViewer model={model} height="100%" />
        ) : (
          <div className="empty mu">{t('nomedia')}</div>
        )}
        <div style={{position: 'absolute', left: 20, top: 16, pointerEvents: 'none'}}>
          <div className="cap gd">{t('Showcase')}</div>
          <h2 className="display-lg">{v.name}</h2>
          <span className="mu">
            {v.plate} · {v.year}
          </span>
        </div>
        {model && v.photo && (
          <div style={{position: 'absolute', right: 14, bottom: 14, display: 'flex', gap: 8}}>
            <button className={'btn ' + (view === '3d' ? '' : 'g')} onClick={() => setMode('3d')}>
              {t('m3d')}
            </button>
            <button className={'btn ' + (view === 'photo' ? '' : 'g')} onClick={() => setMode('photo')}>
              {t('mphoto')}
            </button>
          </div>
        )}
      </div>,
      {padding: 10},
    ),
    hero: card(
      <div className="row hero-row" style={{gap: 30, justifyContent: 'flex-start'}}>
        <Ring s={total} />
        <div>
          <div className="cap">{t('health')}</div>
          <h2 className="display-xl">{t(label(total))}</h2>
          <p className="mu">
            {v.plate} · {v.odo.toLocaleString()} km
          </p>
          <p className="cap gd">✓ {t('inst')}</p>
          <div className="row" style={{justifyContent: 'flex-start', marginTop: 12}}>
            <button className="btn" onClick={() => go('drive')}>
              {t('drive')}
            </button>
            <button className="btn g" onClick={() => go('performance')}>
              {t('performance')}
            </button>
          </div>
        </div>
      </div>,
    ),
    // Next three services, soonest first.
    reminder: card(
      <>
        <div className="row" style={{marginBottom: 10}}>
          <h3>{t('mrem')}</h3>
          <button className="btn g" onClick={() => go('maintenance')}>
            {t('mgo')}
          </button>
        </div>
        {upcoming.map((i) => (
          <div key={i.key} className="row" style={{padding: '9px 0', borderBottom: '1px solid var(--bd)'}}>
            <span>
              <span className={i.tone}>●</span> {t('mc_' + i.key)}
            </span>
            <span className="mu">
              {fmtDate(i.due)} · {i.remainingKm.toLocaleString()} km
            </span>
          </div>
        ))}
        {upcoming.every((i) => i.tone === 'ok') && (
          <p className="ok" style={{margin: '10px 0 0'}}>
            {t('mallok')}
          </p>
        )}
      </>,
    ),
    map: card(
      <>
        <div className="row" style={{marginBottom: 10}}>
          <h3>{t('loc')}</h3>
          <span className="mu">{t('updated')}</span>
        </div>
        <div style={{flex: 1, minHeight: 0}}>
          <Map id={v.id} />
        </div>
        <p className="mu" style={{margin: '8px 0 0'}}>
          {t('parked')}
        </p>
      </>,
    ),
    alerts: card(
      <>
        <h3 style={{marginBottom: 12}}>{t('alerts')}</h3>
        {alerts.map((a, i) => (
          <div key={i} className="row" style={{padding: '10px 0', borderBottom: '1px solid var(--bd)'}}>
            <span>
              <span className={a.tone}>●</span> {a.text}
            </span>
            <span className="mu">{a.time}</span>
          </div>
        ))}
      </>,
    ),
  };
  COMPONENTS.forEach((c, i) => {
    const [status, tone] = statusOf(v.h[i]);
    const value = live?.[c.key];
    widgets[c.key] = card(
      <>
        <div className="row">
          <span className="cap">{t(c.key)}</span>
          <span className={'pill ' + tone}>{t(status)}</span>
        </div>
        <div className="big" style={{margin: '8px 0'}}>
          {value != null ? (+value).toFixed(c.decimals) : '—'}{' '}
          <small className="mu" style={{fontSize: 13, fontFamily: 'var(--font-body)'}}>
            {c.unit}
          </small>
        </div>
        <div className={'bar ' + tone}>
          <b style={{width: v.h[i] + '%'}} />
        </div>
      </>,
    );
  });

  return (
    <>
      <div className="row layout-tools" style={{justifyContent: 'flex-end', marginBottom: 14, gap: 8}}>
        {editing ? (
          <>
            <button className="btn g d" onClick={reset}>
              {t('lreset')}
            </button>
            <button className="btn" onClick={save}>
              {t('save')}
            </button>
          </>
        ) : (
          <button className="btn g" onClick={() => setEditing(true)}>
            ⠿ {t('custom')}
          </button>
        )}
      </div>
      {editing && <p className="mu edit-hint">{t('edithint')}</p>}
      <div className={editing ? 'editing' : ''}>
        <Grid
          layouts={{lg: layout, md: LAYOUT_MD, xs: LAYOUT_XS}}
          breakpoints={{lg: 900, md: 560, xs: 0}}
          cols={{lg: 10, md: 6, xs: 2}}
          rowHeight={30}
          margin={[18, 18]}
          containerPadding={[0, 0]}
          isDraggable={editing}
          isResizable={editing}
          draggableHandle=".drag-handle"
          onLayoutChange={(_: Layout[], all: any) => {
            // Keep widgets that are not rendered right now (e.g. while data loads) in the saved layout.
            if (editing && all.lg)
              setLayout((prev) => prev.map((p) => all.lg.find((l: Layout) => l.i === p.i) ?? p));
          }}
        >
          {layout
            .filter((l) => widgets[l.i])
            .map((l) => (
              <div key={l.i}>{widgets[l.i]}</div>
            ))}
        </Grid>
      </div>
    </>
  );
}

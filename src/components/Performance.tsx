import {Chart} from './Chart';
import {useTelemetry} from '../hooks/useTelemetry';
import {t} from '../lib/i18n';

const COLORS: Record<string, string> = {speed: '#CDB27A', rpm: '#7FA6D9', accel: '#7FB69A', eff: '#B79BD9'};

const CHARTS = [
  {key: 'speed', title: 'speed', decimals: 0},
  {key: 'rpm', title: 'rpm', decimals: 0},
  {key: 'accel', title: 'accel', decimals: 1},
  {key: 'eff', title: 'eff', decimals: 1},
];

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const stdev = (xs: number[]) => Math.sqrt(avg(xs.map((x) => (x - avg(xs)) ** 2)));
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function Performance({v}: any) {
  const {d} = useTelemetry(v);
  if (!v || v.status !== 'active') return <p className="mu">{t('pmsg')}</p>;
  if (!d) return <p className="mu">…</p>;

  const speed = d.series.map((p: any) => p.speed);
  const rpm = d.series.map((p: any) => p.rpm);
  const accel = d.series.map((p: any) => p.accel);
  const eff = d.series.map((p: any) => p.eff);

  // Scores are derived from the telemetry series and the vehicle's brake health.
  const style = [
    {key: 'smooth', value: clamp(100 - stdev(accel) * 18)},
    {key: 'braking', value: clamp(v.h[3] * 0.6 + 40 - stdev(speed) / 2)},
    {key: 'throttle', value: clamp(100 - stdev(rpm) / 20)},
  ];
  const recommendations = [style[1].value < 80 && 'r_brake', style[0].value < 85 && 'r_smooth'].filter(
    Boolean,
  ) as string[];

  return (
    <>
      <p className="mu">{t('last')}</p>
      <div className="grid compact" style={{marginBottom: 18}}>
        {[
          [t('avgspeed'), avg(speed).toFixed(0) + ' km/h'],
          [t('maxrpm'), Math.max(...rpm).toFixed(0)],
          [t('avgeff'), avg(eff).toFixed(1) + ' km/L'],
        ].map(([label, value]) => (
          <div className="glass" key={label}>
            <div className="cap">{label}</div>
            <div className="big">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid wide">
        {CHARTS.map((c) => (
          <Chart
            key={c.key}
            pts={d.series}
            k={c.key}
            title={t(c.title)}
            dec={c.decimals}
            color={COLORS[c.key]}
          />
        ))}
      </div>

      <div className="glass" style={{marginTop: 18}}>
        <h3 style={{marginBottom: 14}}>{t('style')}</h3>
        <div className="grid wide">
          {style.map((s) => (
            <div key={s.key}>
              <div className="row">
                <span>{t(s.key)}</span>
                <b className="gd">{s.value}</b>
              </div>
              <div className={'bar ' + (s.value >= 70 ? 'ok' : 'wn')} style={{marginTop: 8}}>
                <b style={{width: s.value + '%'}} />
              </div>
            </div>
          ))}
        </div>
        <h3 style={{margin: '18px 0 8px', fontSize: 22}}>{t('rec')}</h3>
        {(recommendations.length ? recommendations : ['r_good']).map((r) => (
          <p key={r} className="mu" style={{margin: '4px 0'}}>
            • {t(r)}
          </p>
        ))}
      </div>
    </>
  );
}

import {useEffect, useState} from 'react';
import {api} from '../lib/utils';
import {t} from '../lib/i18n';
import {fmtDate, forecast} from '../lib/maintenance';

// Demo list of workshops (placeholders, not real addresses).
const CENTERS = [
  {name: 'Ian Foundation · Jakarta Selatan', hours: 'Mon–Sat · 08:00–18:00'},
  {name: 'Ian Foundation · BSD City', hours: 'Mon–Sat · 08:00–17:00'},
  {name: 'Ian Foundation · Kelapa Gading', hours: 'Mon–Sun · 09:00–17:00'},
];

export function Maintenance({v, go}: any) {
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    if (v)
      api('services?vehicle=' + v.id)
        .then(setHistory)
        .catch(() => setHistory([]));
  }, [v?.id]);

  if (!v) return <p className="mu">{t('none')}</p>;
  const items = forecast(v);
  const next = items[0];

  return (
    <>
      <div
        className="glass"
        style={{borderColor: next.tone === 'ok' ? 'var(--bd)' : `var(--${next.tone === 'cr' ? 'cr' : 'wn'})`}}
      >
        <div className="row">
          <div>
            <div className="cap gd">{t('mnext')}</div>
            <h2>
              {t('mc_' + next.key)} · {fmtDate(next.due)}
            </h2>
            <p className="mu" style={{margin: '4px 0 0'}}>
              {next.remainingKm.toLocaleString()} km · {next.days} {t('days')}
            </p>
          </div>
          <button className="btn" onClick={() => go('vehicles')}>
            {t('mlog')}
          </button>
        </div>
      </div>

      <h3 style={{margin: '26px 0 14px'}}>{t('mlife')}</h3>
      <div className="grid">
        {items.map((i) => (
          <div className="glass" key={i.key}>
            <div className="row">
              <span className="cap">{t('mc_' + i.key)}</span>
              <span className={'pill ' + i.tone}>{i.health}%</span>
            </div>
            <div className="big" style={{margin: '8px 0'}}>
              {i.remainingKm.toLocaleString()}{' '}
              <small className="mu" style={{fontSize: 13, fontFamily: 'var(--font-body)'}}>
                km
              </small>
            </div>
            <div className={'bar ' + i.tone}>
              <b style={{width: i.health + '%'}} />
            </div>
            <p className="mu" style={{margin: '10px 0 0'}}>
              {t('mdue')} {fmtDate(i.due)}
            </p>
          </div>
        ))}
      </div>

      <div className="grid wide" style={{marginTop: 26}}>
        <div className="glass">
          <h3 style={{marginBottom: 12}}>{t('mtime')}</h3>
          {items.map((i) => (
            <div
              key={i.key}
              style={{display: 'flex', gap: 14, padding: '10px 0', borderBottom: '1px solid var(--bd)'}}
            >
              <span className={i.tone}>◆</span>
              <div style={{flex: 1}}>
                <div>{t('mc_' + i.key)}</div>
                <div className="mu">
                  {fmtDate(i.due)} · {i.days} {t('days')}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="glass">
          <h3 style={{marginBottom: 12}}>{t('services')}</h3>
          {history.length === 0 && <p className="mu">{t('none')}</p>}
          {history.map((s) => (
            <div key={s.id} className="row" style={{padding: '10px 0', borderBottom: '1px solid var(--bd)'}}>
              <div>
                <div>{s.component}</div>
                <div className="mu">
                  {s.date} · {s.odo.toLocaleString()} km
                </div>
              </div>
              <span className="gd">IDR{s.cost}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="glass" style={{marginTop: 18}}>
        <h3 style={{marginBottom: 12}}>{t('mcenters')}</h3>
        <div className="grid">
          {CENTERS.map((c) => (
            <div key={c.name}>
              <div>{c.name}</div>
              <div className="mu">{c.hours}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

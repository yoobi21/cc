import {useState} from 'react';
import {t} from '../lib/i18n';

// PDF documents generated on the server for the selected vehicle.
const DOCS = [
  {id: 'invoice', icon: '▤', title: 'doc_inv', desc: 'doc_inv_d'},
  {id: 'maintenance', icon: '✦', title: 'doc_mnt', desc: 'doc_mnt_d'},
  {id: 'agreement', icon: '✎', title: 'doc_pks', desc: 'doc_pks_d'},
];

export function Documents({v}: any) {
  const [period, setPeriod] = useState('all');
  if (!v) return <p className="mu">{t('none')}</p>;

  const href = (id: string) =>
    `/api/pdf/${id}?vehicle=${v.id}` + (id === 'invoice' ? `&period=${period}` : '');

  return (
    <>
      <p className="mu" style={{marginTop: 0}}>
        {t('docnote')}{' '}
        <span className="gd">
          {v.name} · {v.plate}
        </span>
      </p>
      <div className="grid">
        {DOCS.map((d) => (
          <div className="glass" key={d.id} style={{display: 'flex', flexDirection: 'column', gap: 10}}>
            <div className="cap gd">{d.icon} PDF</div>
            <h2>{t(d.title)}</h2>
            <p className="mu" style={{margin: 0, flex: 1}}>
              {t(d.desc)}
            </p>
            {d.id === 'invoice' && (
              <label style={{margin: 0}}>
                <span className="cap">{t('period')}</span>
                <select value={period} onChange={(e) => setPeriod(e.target.value)}>
                  <option value="all">{t('p_all')}</option>
                  <option value="90">{t('p_90')}</option>
                  <option value="365">{t('p_365')}</option>
                </select>
              </label>
            )}
            <a
              className="btn"
              href={href(d.id)}
              download
              style={{textAlign: 'center', textDecoration: 'none'}}
            >
              {t('dl')}
            </a>
          </div>
        ))}
      </div>
    </>
  );
}

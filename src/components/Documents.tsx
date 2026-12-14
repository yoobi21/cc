import {useState} from 'react';
import {api} from '../lib/utils';
import {t} from '../lib/i18n';

// PDF documents for the selected vehicle. They are built in the browser from data the API returns.
const DOCS = [
  {id: 'invoice', icon: '▤', title: 'doc_inv', desc: 'doc_inv_d'},
  {id: 'maintenance', icon: '✦', title: 'doc_mnt', desc: 'doc_mnt_d'},
  {id: 'agreement', icon: '✎', title: 'doc_pks', desc: 'doc_pks_d'},
];

function saveFile(file: {name: string; bytes: Uint8Array}) {
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], {type: 'application/pdf'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Documents({v}: any) {
  const [period, setPeriod] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (!v) return <p className="mu">{t('none')}</p>;

  const download = async (kind: string) => {
    setBusy(kind);
    setError('');
    try {
      const data = await api(`pdf-data?vehicle=${v.id}${kind === 'agreement' ? '&signature=1' : ''}`);
      const pdf = await import('../lib/pdf'); // loaded only when needed
      const ctx = {owner: data.owner, vehicle: data.vehicle, services: data.services};
      const file =
        kind === 'invoice'
          ? await pdf.invoicePdf({...ctx, period})
          : kind === 'maintenance'
            ? await pdf.maintenancePdf(ctx)
            : await pdf.agreementPdf({...ctx, signature: data.signature});
      saveFile(file);
    } catch (e: any) {
      setError(t('dlfail'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <p className="mu" style={{marginTop: 0}}>
        {t('docnote')}{' '}
        <span className="gd">
          {v.name} · {v.plate}
        </span>
      </p>
      {error && <p className="cr">{error}</p>}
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
            <button className="btn" disabled={busy !== null} onClick={() => download(d.id)}>
              {busy === d.id ? t('dlbusy') : t('dl')}
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

import {useEffect, useState} from 'react';
import {api} from '../lib/utils';
import {t} from '../lib/i18n';
import {useModels} from '../hooks/useModels';
import {ModelViewer} from './ModelViewer';
import {Field, Modal} from './ui';

// 3D model library: everyone can browse; admins can add, delete and assign models to vehicles.
export function Showroom({v, me, reload}: any) {
  const [refresh, setRefresh] = useState(0);
  const models = useModels(refresh);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<any>(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState('');
  useEffect(() => setPhoto(v?.photo ?? ''), [v?.id]);
  const isAdmin = me.role === 'admin';

  const selected =
    models.find((m) => m.id === selectedId) ?? models.find((m) => m.id === v?.modelId) ?? models[0];

  // Runs an API call, then refreshes the model list and vehicles.
  const run = async (fn: () => Promise<any>) => {
    try {
      setError('');
      await fn();
      setRefresh((n) => n + 1);
      reload();
    } catch (e: any) {
      setError(t('e_' + e));
    }
  };

  if (!selected) return <p className="mu">{t('none')}</p>;

  return (
    <>
      <div className="row" style={{marginBottom: 14}}>
        <h2>{t('mlib')}</h2>
        {isAdmin && (
          <button className="btn" onClick={() => setForm({name: '', url: ''})}>
            + {t('madd')}
          </button>
        )}
      </div>
      {error && <p className="cr">{error}</p>}

      <div className="glass">
        <ModelViewer model={selected} height="min(62vh, 640px)" />
        <div className="row" style={{marginTop: 12}}>
          <div>
            <h3>{selected.name}</h3>
            <span className="mu">{t('mhint')}</span>
          </div>
          {v && isAdmin && (
            <button
              className="btn g"
              disabled={v.modelId === selected.id}
              onClick={() => run(() => api('vehicles/' + v.id, 'PUT', {...v, modelId: selected.id}))}
            >
              {v.modelId === selected.id ? '✓ ' + t('mcur') : t('muse') + ' · ' + v.plate}
            </button>
          )}
        </div>
      </div>

      {v && isAdmin && (
        <div className="glass" style={{marginTop: 18}}>
          <label style={{margin: 0}}>
            <span className="cap">
              {t('pphoto')} · {v.plate}
            </span>
            <div className="row" style={{flexWrap: 'nowrap'}}>
              <input value={photo} onChange={(e) => setPhoto(e.target.value)} placeholder="https://…" />
              <button
                type="button"
                className="btn g"
                onClick={() => run(() => api('vehicles/' + v.id, 'PUT', {...v, photo}))}
              >
                {t('save')}
              </button>
            </div>
          </label>
        </div>
      )}

      <div className="grid" style={{marginTop: 18}}>
        {models.map((m) => (
          <div
            key={m.id}
            className="glass"
            style={{cursor: 'pointer', borderColor: m.id === selected.id ? 'var(--gd)' : undefined}}
            onClick={() => setSelectedId(m.id)}
          >
            <div className="row">
              <span>{m.name}</span>
              {isAdmin && (
                <button
                  className="btn g d"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(t('confirm'))) run(() => api('models/' + m.id, 'DELETE'));
                  }}
                >
                  {t('del')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {form && (
        <Modal
          close={() => setForm(null)}
          onSubmit={() =>
            run(async () => {
              await api('models', 'POST', form);
              setForm(null);
            })
          }
        >
          <h2>{t('madd')}</h2>
          <Field l={t('mname')} v={form.name} placeholder={t('AE86 TRUENO')} set={(x: string) => setForm({...form, name: x})} />
          <Field l={t('murl')} v={form.url} placeholder={"https://raw.githubusercontent.com/yoobi21/3d-models-car/main/[MODEL_NAME].glb"} set={(x: string) => setForm({...form, url: x})} type="url" />
          <text className="linkgithub">https://raw.githubusercontent.com/yoobi21/3d-models-car/main/[MODEL_NAME].glb</text>
        </Modal>
      )}
    </>
  );
}

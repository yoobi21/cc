import {useEffect, useState} from 'react';
import {api} from '../lib/utils';
import {t} from '../lib/i18n';
import {Field, Modal} from './ui';
export function Vehicles({me, vs, reload, toast, users, cur, setCur}: any) {
  const adm = me.role === 'admin',
    can = (p: string) => adm || me.perms.includes(p);
  const [f, setF] = useState<any>(null),
    [sv, setSv] = useState<any[]>([]),
    [sf, setSf] = useState<any>(null);
  const v = vs[cur],
    ls = () =>
      v
        ? api('services?vehicle=' + v.id)
            .then(setSv)
            .catch(() => setSv([]))
        : null;
  useEffect(() => {
    ls();
  }, [v?.id]);
  const run = async (fn: any) => {
    try {
      await fn();
      toast(t('saved'));
      reload();
    } catch (e: any) {
      toast(t('e_' + e));
    }
  };
  return (
    <>
      <div className="row" style={{marginBottom: 14}}>
        <h2>{t('vehicles')}</h2>
        {can('vehicle:create') && (
          <button
            className="btn"
            onClick={() =>
              setF({
                name: '',
                year: 2025,
                plate: '',
                vin: '',
                odo: 0,
                status: 'pending',
                owner: me.id,
              })
            }
          >
            + {t('add')}
          </button>
        )}
      </div>
      <div className="glass sc hide-phone">
        <table>
          <thead>
            <tr>
              {['Model', 'plate', 'vin', 'status', adm ? 'owner' : '', ''].map((c, i) => (
                <th key={i} className="cap">
                  {c && t(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vs.map((x: any, i: number) => (
              <tr
                key={x.id}
                style={{background: i === cur ? 'var(--sf)' : 'none', cursor: 'pointer'}}
                onClick={() => setCur(i)}
              >
                <td>
                  {x.name}
                  <div className="mu">
                    {x.year} · {x.odo.toLocaleString()} km
                  </div>
                </td>
                <td>{x.plate}</td>
                <td className="mu">{x.vin}</td>
                <td>
                  <span className={'pill ' + (x.status === 'active' ? 'ok' : 'wn')}>{t(x.status)}</span>
                </td>
                {adm && <td>{x.ownerName}</td>}
                <td style={{whiteSpace: 'nowrap'}}>
                  {can('vehicle:edit') && (
                    <button
                      className="btn g"
                      onClick={(e) => {
                        e.stopPropagation();
                        setF({...x});
                      }}
                    >
                      {t('edit')}
                    </button>
                  )}{' '}
                  {can('vehicle:delete') && (
                    <button
                      className="btn g d"
                      onClick={(e) => {
                        e.stopPropagation();
                        confirm(t('confirm')) && run(() => api('vehicles/' + x.id, 'DELETE'));
                      }}
                    >
                      {t('del')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!vs.length && <p className="mu">{t('none')}</p>}
      </div>
      {/* Phone: the table is replaced by cards so that status and actions stay visible */}
      <div className="vcards only-phone">
        {vs.map((x: any, i: number) => (
          <div
            key={x.id}
            className="glass vcard"
            style={{borderColor: i === cur ? 'var(--gd)' : undefined}}
            onClick={() => setCur(i)}
          >
            <div className="row">
              <strong>{x.name}</strong>
              <span className={'pill ' + (x.status === 'active' ? 'ok' : 'wn')}>{t(x.status)}</span>
            </div>
            <div className="mu">
              {x.year} · {x.odo.toLocaleString()} km
            </div>
            <div className="vcard-facts">
              <div>
                <span className="cap">{t('plate')}</span>
                <div>{x.plate}</div>
              </div>
              <div>
                <span className="cap">VIN</span>
                <div className="mu">{x.vin}</div>
              </div>
              {adm && (
                <div>
                  <span className="cap">{t('owner')}</span>
                  <div>{x.ownerName}</div>
                </div>
              )}
            </div>
            <div className="row" style={{justifyContent: 'flex-start'}}>
              {can('vehicle:edit') && (
                <button
                  className="btn g"
                  onClick={(e) => {
                    e.stopPropagation();
                    setF({...x});
                  }}
                >
                  {t('edit')}
                </button>
              )}
              {can('vehicle:delete') && (
                <button
                  className="btn g d"
                  onClick={(e) => {
                    e.stopPropagation();
                    confirm(t('confirm')) && run(() => api('vehicles/' + x.id, 'DELETE'));
                  }}
                >
                  {t('del')}
                </button>
              )}
            </div>
          </div>
        ))}
        {!vs.length && <p className="mu">{t('none')}</p>}
      </div>
      {v && (
        <div className="glass" style={{marginTop: 18}}>
          <div className="row">
            <h3>
              {t('services')} · {v.plate}
            </h3>
            {can('service:create') && (
              <button
                className="btn g"
                onClick={() =>
                  setSf({
                    vehicle: v.id,
                    component: 'Engine oil',
                    date: new Date().toISOString().slice(0, 10),
                    odo: v.odo,
                    cost: 0,
                    notes: '',
                  })
                }
              >
                +
              </button>
            )}
          </div>
          <div className="sc">
            <table>
              <tbody>
                {sv.map((s) => (
                  <tr key={s.id}>
                    <td>{s.date}</td>
                    <td>
                      {s.component}
                      <div className="mu">{s.notes}</div>
                    </td>
                    <td>{s.odo.toLocaleString()} km</td>
                    <td>IDR {s.cost.toLocaleString('id-ID')}</td>
                    <td>
                      {can('service:create') && (
                        <button
                          className="btn g d"
                          onClick={() =>
                            run(async () => {
                              await api('services/' + s.id, 'DELETE');
                              ls();
                            })
                          }
                        >
                          ×
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!sv.length && <p className="mu">{t('none')}</p>}
          </div>
        </div>
      )}
      {f && (
        <Modal
          close={() => setF(null)}
          onSubmit={() =>
            run(async () => {
              await api('vehicles' + (f.id ? '/' + f.id : ''), f.id ? 'PUT' : 'POST', f);
              setF(null);
            })
          }
        >
          <h2>{f.id ? t('edit') : t('add')}</h2>
          <Field l="Model" v={f.name} set={(x: any) => setF({...f, name: x})} />
          <Field l={t('plate')} v={f.plate} set={(x: any) => setF({...f, plate: x})} />
          <Field
            l={t('vin')}
            v={f.vin}
            set={(x: any) => setF({...f, vin: x.toUpperCase()})}
            maxLength={17}
            minLength={17}
          />
          <div className="row">
            <Field l={t('year')} type="number" v={f.year} set={(x: any) => setF({...f, year: x})} />
            <Field l={t('odo')} type="number" v={f.odo} set={(x: any) => setF({...f, odo: x})} />
          </div>
          {adm && (
            <>
              <label>
                <span className="cap">{t('owner')}</span>
                <select value={f.owner} onChange={(e) => setF({...f, owner: e.target.value})}>
                  {users.map((u: any) => (
                    <option key={u.id} value={u.id}>
                      {u.name} · {u.email}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="cap">{t('status')}</span>
                <select value={f.status} onChange={(e) => setF({...f, status: e.target.value})}>
                  <option value="pending">{t('pending')}</option>
                  <option value="active">{t('active')}</option>
                </select>
              </label>
            </>
          )}
        </Modal>
      )}
      {sf && (
        <Modal
          close={() => setSf(null)}
          onSubmit={() =>
            run(async () => {
              await api('services', 'POST', sf);
              setSf(null);
              ls();
            })
          }
        >
          <h2>{t('services')}</h2>
          <label>
            <span className="cap">{t('component')}</span>
            <select value={sf.component} onChange={(e) => setSf({...sf, component: e.target.value})}>
              {['Engine oil', 'Battery', 'Brake pads', 'Tires', 'Coolant'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <Field l={t('date')} type="date" v={sf.date} set={(x: any) => setSf({...sf, date: x})} />
          <Field l={t('odo')} type="number" v={sf.odo} set={(x: any) => setSf({...sf, odo: x})} />
          <Field l={t('cost')} type="number" v={sf.cost} set={(x: any) => setSf({...sf, cost: x})} />
          <label>
            <span className="cap">{t('notes')}</span>
            <input value={sf.notes} onChange={(e) => setSf({...sf, notes: e.target.value})} />
          </label>
        </Modal>
      )}
    </>
  );
}

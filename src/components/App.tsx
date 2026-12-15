import {useCallback, useEffect, useState} from 'react';
import {api} from '../lib/utils';
import {i18n, t} from '../lib/i18n';
import {Field} from './ui';
import {Overview} from './Overview';
import {Performance} from './Performance';
import Drive from './Drive';
import {Showroom} from './Showroom';
import {Maintenance} from './Maintenance';
import {Documents} from './Documents';
import {Logo} from './Logo';
import {Vehicles} from './Vehicles';
import {Admin} from './Admin';
export default function App() {
  const [me, setMe] = useState<any>(null),
    [ready, setReady] = useState(false),
    [lang, setLang] = useState('id'),
    [tab, setTab] = useState('overview'),
    [vs, setVs] = useState<any[]>([]),
    [users, setUsers] = useState<any[]>([]),
    [cur, setCur] = useState(0),
    [msg, setMsg] = useState(''),
    [mode, setMode] = useState('login'),
    [fm, setFm] = useState<any>({email: 'alexander@hartono.family', password: 'demo1234'}),
    [th, setTh] = useState('dark');
  i18n.lang = lang;
  const [menu, setMenu] = useState(false); // slide-in navigation on tablet and phone
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const toast = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2800);
  };
  const reload = useCallback(() => {
    api('vehicles')
      .then(setVs)
      .catch(() => {});
    api('users')
      .then(setUsers)
      .catch(() => setUsers([]));
  }, []);
  useEffect(() => {
    api('auth/me')
      .then((u) => {
        setMe(u);
        reload();
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = th;
    document.documentElement.lang = lang;
  }, [th, lang]);
  if (!ready) return null;
  const Lang = (
    <button className="btn g" onClick={() => setLang(lang === 'id' ? 'en' : 'id')}>
      {lang === 'id' ? 'EN' : 'ID'}
    </button>
  );
  if (!me)
    return (
      <div style={{minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20}}>
        <form
          className="glass"
          style={{width: '100%', maxWidth: 400}}
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const u = await api('auth/' + mode, 'POST', fm);
              setMe(u);
              reload();
            } catch (x: any) {
              toast(t('e_' + x));
            }
          }}
        >
          <div className="row">
            <Logo />
            {Lang}
          </div>
          <h1 style={{margin: '14px 0'}}>{t(mode === 'login' ? 'signin' : 'register')}</h1>
          {mode === 'register' && (
            <Field l={t('name')} v={fm.name} set={(x: any) => setFm({...fm, name: x})} />
          )}
          <Field l={t('email')} type="email" v={fm.email} set={(x: any) => setFm({...fm, email: x})} />
          <Field
            l={t('password')}
            type="password"
            v={fm.password}
            set={(x: any) => setFm({...fm, password: x})}
          />
          <button className="btn" style={{width: '100%'}}>
            {t(mode === 'login' ? 'signin' : 'register')}
          </button>
          <p className="mu" style={{textAlign: 'center'}}>
            <a
              href="#"
              className="gd"
              onClick={(e) => {
                e.preventDefault();
                setMode(mode === 'login' ? 'register' : 'login');
              }}
            >
              {t(mode === 'login' ? 'register' : 'signin')}
            </a>
          </p>
          <p className="cap" style={{textAlign: 'center'}}>
            Ian Foundation · Exclusive installation partner
          </p>
          {msg && <div className="toast">{msg}</div>}
        </form>
      </div>
    );
  const tabs = [
      'overview',
      'performance',
      'drive',
      'maintenance',
      'documents',
      'showroom',
      'vehicles',
      ...(me.role === 'admin' ? ['admin'] : []),
    ],
    v = vs[cur];
  return (
    <div className="layout">
      <header className="topbar">
        <button className="icon-btn" aria-label={t('menu')} onClick={() => setMenu(true)}>
          ☰
        </button>
        <Logo />
        <span style={{width: 42}} />
      </header>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <aside className={menu ? 'open' : ''}>
        <div className="row" style={{margin: '0 0 22px 4px', flexWrap: 'nowrap'}}>
          <Logo />
          <button className="icon-btn drawer-close" aria-label={t('close')} onClick={() => setMenu(false)}>
            ✕
          </button>
        </div>
        {tabs.map((name) => (
          <button
            key={name}
            data-tab={name}
            className={'nv ' + (tab === name ? 'on' : '')}
            onClick={() => {
              setTab(name);
              setMenu(false);
            }}
          >
            {t(name)}
          </button>
        ))}
        <div style={{marginTop: 'auto'}} className="mu">
          <p style={{margin: '0 8px'}}>
            {me.name}
            <br />
            <small>{me.role}</small>
          </p>
          <div className="row">
            <button className="btn g" onClick={() => setTh(th === 'dark' ? 'light' : 'dark')}>
              ◐
            </button>
            {Lang}
            <button
              className="btn g"
              onClick={() =>
                api('auth/logout', 'POST').then(() => {
                  setMe(null);
                  setVs([]);
                })
              }
            >
              {t('logout')}
            </button>
          </div>
        </div>
      </aside>
      <main>
        <div className="page-head">
          <h1>{t(tab)}</h1>
          {tab !== 'admin' && vs.length > 0 && (
            <select
              className="vehicle-select"
              aria-label="Vehicle"
              value={cur}
              onChange={(e) => setCur(+e.target.value)}
            >
              {vs.map((x: any, i: number) => (
                <option key={x.id} value={i}>
                  {x.name} · {x.plate}
                </option>
              ))}
            </select>
          )}
        </div>
        {tab === 'overview' && <Overview v={v} go={setTab} />}
        {tab === 'performance' && <Performance v={v} />}
        {tab === 'drive' && <Drive v={v} />}
        {tab === 'maintenance' && <Maintenance v={v} go={setTab} />}
        {tab === 'documents' && <Documents v={v} />}
        {tab === 'showroom' && <Showroom v={v} me={me} reload={reload} />}
        {tab === 'vehicles' && (
          <Vehicles
            me={me}
            vs={vs}
            reload={reload}
            toast={toast}
            users={users.length ? users : [me]}
            cur={cur}
            setCur={setCur}
          />
        )}
        {tab === 'admin' && <Admin me={me} users={users} reload={reload} toast={toast} />}
      </main>
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </div>
  );
}

import {useCallback, useEffect, useState} from 'react';
import {api} from '../lib/utils';
import {i18n, t} from '../lib/i18n';
import {Admin} from './Admin';
import {Documents} from './Documents';
import Drive from './Drive';
import {Field} from './ui';
import {Icon} from './icons';
import {Logo} from './Logo';
import {Maintenance} from './Maintenance';
import {Overview} from './Overview';
import {Performance} from './Performance';
import {initials, Profile} from './Profile';
import {Showroom} from './Showroom';
import {Vehicles} from './Vehicles';

// Sidebar structure: each inner list is one group, separated by a thin line.
const NAV = [
  ['overview', 'performance', 'drive'],
  ['maintenance', 'documents'],
  ['Showcase', 'vehicles'],
];

const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};

export default function App() {
  const [me, setMe] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState('id');
  const [theme, setTheme] = useState('dark');
  const [tab, setTab] = useState('overview');
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [cur, setCur] = useState(0);
  const [msg, setMsg] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({name: '', email: '', password: ''});
  const [dbError, setDbError] = useState(false);
  const [menu, setMenu] = useState(false); // slide-in navigation on tablet and phone
  const [collapsed, setCollapsed] = useState(false); // icon-only sidebar on desktop
  i18n.lang = lang;

  const toast = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 3200);
  };

  // Vehicles for everyone; the user list only for admins.
  const reload = useCallback(
    (role?: any) => {
      api('vehicles')
        .then(setVehicles)
        .catch(() => {});
      if ((typeof role === 'string' ? role : me?.role) === 'admin')
        api('users')
          .then(setUsers)
          .catch(() => setUsers([]));
    },
    [me?.role],
  );

  // First visit: restore the session and the saved preferences.
  useEffect(() => {
    setLang(store.get('cc.lang') ?? 'id');
    setTheme(store.get('cc.theme') ?? 'dark');
    setCollapsed(store.get('cc.sidebar') === 'collapsed');
    api('auth/me')
      .then((u) => {
        setMe(u);
        reload(u.role);
      })
      .catch((e) => e === 'nodb' && setDbError(true))
      .finally(() => setReady(true));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    store.set('cc.theme', theme);
    store.set('cc.lang', lang);
  }, [theme, lang]);

  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    store.set('cc.sidebar', next ? 'collapsed' : 'open');
    setTimeout(() => window.dispatchEvent(new Event('resize')), 300); // let the dashboard grid re-measure
  };

  const logout = () =>
    api('auth/logout', 'POST').then(() => {
      setMe(null);
      setVehicles([]);
      setTab('overview');
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const u = await api('auth/' + mode, 'POST', form);
      setMe(u);
      setForm({name: '', email: '', password: ''});
      reload(u.role);
    } catch (x: any) {
      toast(t('e_' + x));
    }
  };

  const LangButton = (
    <button className="btn g" onClick={() => setLang(lang === 'id' ? 'en' : 'id')}>
      {lang === 'id' ? 'EN' : 'ID'}
    </button>
  );

  if (!ready) return null;

  // ---------- Sign in / register ----------
  if (!me) {
    return (
      <div style={{minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20}}>
        <form className="glass" style={{width: '100%', maxWidth: 400}} onSubmit={submit}>
          <div className="row" style={{flexWrap: 'nowrap'}}>
            <Logo />
            {LangButton}
          </div>
          <h1 style={{margin: '18px 0 14px'}}>{t(mode === 'login' ? 'signin' : 'register')}</h1>
          {dbError && <p className="cr">{t('e_nodb')}</p>}
          {mode === 'register' && (
            <Field l={t('name')} placeholder={t('nameholder')} v={form.name} set={(x: string) => setForm({...form, name: x})} />
          )}
          <Field
            l={t('email')}
            type="email"
            placeholder={t('email_placeholder')}
            v={form.email}
            set={(x: string) => setForm({...form, email: x})}
          />
          <Field
            l={t('password')}
            placeholder={t('password_placeholder')}
            type="password"
            v={form.password}
            set={(x: string) => setForm({...form, password: x})}
          />
          <button className="btn" style={{width: '100%'}} disabled={dbError}>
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
        </form>
        {msg && (
          <div className="toast" role="status">
            {msg}
          </div>
        )}
      </div>
    );
  }

  // ---------- Signed in ----------
  const groups = me.role === 'admin' ? [...NAV, ['admin']] : NAV;
  const v = vehicles[cur];
  const open = (name: string) => {
    setTab(name);
    setMenu(false);
    window.scrollTo(0, 0);
  };
  const navButton = (name: string) => (
    <button
      key={name}
      data-tab={name}
      title={t(name)}
      className={'nv ' + (tab === name ? 'on' : '')}
      onClick={() => open(name)}
    >
      <Icon name={name} />
      <span className="label">{t(name)}</span>
    </button>
  );

  return (
    <div className={'layout' + (collapsed ? ' collapsed' : '')}>
      <header className="topbar">
        <button className="icon-btn" aria-label={t('menu')} onClick={() => setMenu(true)}>
          ☰
        </button>
        <Logo />
        <span style={{width: 42}} />
      </header>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}

      <aside className={menu ? 'open' : ''}>
        <div className="side-head">
          <Logo />
          <button className="icon-btn drawer-close" aria-label={t('close')} onClick={() => setMenu(false)}>
            ✕
          </button>
        </div>
        <nav className="side-nav">
          {groups.map((group, i) => (
            <div className="nav-group" key={i}>
              {group.map(navButton)}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <button
            data-tab="account"
            title={t('account')}
            className={'nv profile-chip ' + (tab === 'account' ? 'on' : '')}
            onClick={() => open('account')}
          >
            <span className="avatar">{initials(me.name)}</span>
            <span className="chip-text">
              <b>{me.name}</b>
              <small>{me.role}</small>
            </span>
          </button>
          <button
            className="nv collapse-btn"
            onClick={toggleSidebar}
            aria-label={t('collapse')}
            title={t('collapse')}
          >
            <Icon name="chevrons" />
          </button>
        </div>
      </aside>

      <main>
        <div className="page-head">
          <h1>{t(tab)}</h1>
          {tab !== 'admin' && tab !== 'account' && vehicles.length > 0 && (
            <select
              className="vehicle-select"
              aria-label="Vehicle"
              value={cur}
              onChange={(e) => setCur(+e.target.value)}
            >
              {vehicles.map((x: any, i: number) => (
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
        {tab === 'Showcase' && <Showroom v={v} me={me} reload={reload} />}
        {tab === 'vehicles' && (
          <Vehicles
            me={me}
            vs={vehicles}
            reload={reload}
            toast={toast}
            users={users.length ? users : [me]}
            cur={cur}
            setCur={setCur}
          />
        )}
        {tab === 'admin' && <Admin me={me} users={users} reload={reload} toast={toast} />}
        {tab === 'account' && (
          <Profile
            me={me}
            setMe={setMe}
            lang={lang}
            setLang={setLang}
            theme={theme}
            setTheme={setTheme}
            toast={toast}
            onLogout={logout}
          />
        )}
      </main>
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </div>
  );
}

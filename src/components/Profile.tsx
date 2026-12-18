import {useState} from 'react';
import {api} from '../lib/utils';
import {t} from '../lib/i18n';
import {Field} from './ui';

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

// Segmented switch, e.g. for language and theme.
const Segmented = ({
  value,
  options,
  onChange,
}: {
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) => (
  <div className="seg" role="group">
    {options.map(([v, label]) => (
      <button key={v} type="button" className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
        {label}
      </button>
    ))}
  </div>
);

export function Profile({me, setMe, lang, setLang, theme, setTheme, toast, onLogout}: any) {
  const [name, setName] = useState(me.name);
  const [pw, setPw] = useState({current: '', next: '', again: ''});

  const run = async (fn: () => Promise<any>, done: string) => {
    try {
      await fn();
      toast(t(done));
    } catch (e: any) {
      toast(t('e_' + e));
    }
  };

  return (
    <div className="account-grid">
      <div className="glass" style={{display: 'grid', gap: 14}}>
        <div className="row" style={{justifyContent: 'flex-start', gap: 16, flexWrap: 'nowrap'}}>
          <span className="avatar lg">{initials(me.name)}</span>
          <div style={{minWidth: 0}}>
            <h2 style={{overflowWrap: 'anywhere'}}>{me.name}</h2>
            <div className="mu" style={{overflowWrap: 'anywhere'}}>
              {me.email}
            </div>
          </div>
        </div>
        <div>
          <div className="cap" style={{marginBottom: 6}}>
            {t('role')}
          </div>
          <span className="pill gd">{me.role}</span>
        </div>
        {me.role !== 'admin' && (
          <div>
            <div className="cap" style={{marginBottom: 6}}>
              {t('perms')}
            </div>
            <div className="row" style={{justifyContent: 'flex-start', gap: 6}}>
              {me.perms.length ? (
                me.perms.map((p: string) => (
                  <span key={p} className="pill mu">
                    {t(p)}
                  </span>
                ))
              ) : (
                <span className="mu">—</span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="glass">
        <h3 style={{marginBottom: 14}}>{t('p_identity')}</h3>
        <Field l={t('name')} v={name} set={setName} />
        <label>
          <span className="cap">{t('email')}</span>
          <input value={me.email} disabled />
        </label>
        <button
          className="btn"
          disabled={!name.trim() || name === me.name}
          onClick={() => run(async () => setMe(await api('profile', 'PUT', {name})), 'saved')}
        >
          {t('save')}
        </button>
      </div>

      <div className="glass">
        <h3 style={{marginBottom: 14}}>{t('p_prefs')}</h3>
        <div className="row" style={{marginBottom: 14}}>
          <span>{t('p_lang')}</span>
          <Segmented
            value={lang}
            options={[
              ['id', 'Indonesia'],
              ['en', 'English'],
            ]}
            onChange={setLang}
          />
        </div>
        <div className="row">
          <span>{t('p_theme')}</span>
          <Segmented
            value={theme}
            options={[
              ['dark', t('dark')],
              ['light', t('light')],
            ]}
            onChange={setTheme}
          />
        </div>
      </div>

      <div className="glass">
        <h3 style={{marginBottom: 14}}>{t('p_security')}</h3>
        <Field
          l={t('p_cur')}
          type="password"
          v={pw.current}
          set={(x: string) => setPw({...pw, current: x})}
        />
        <Field l={t('p_new')} type="password" v={pw.next} set={(x: string) => setPw({...pw, next: x})} />
        <Field l={t('p_again')} type="password" v={pw.again} set={(x: string) => setPw({...pw, again: x})} />
        <button
          className="btn"
          onClick={() => {
            if (pw.next !== pw.again) return toast(t('e_mismatch'));
            run(async () => {
              await api('password', 'POST', {current: pw.current, next: pw.next});
              setPw({current: '', next: '', again: ''});
            }, 'pwsaved');
          }}
        >
          {t('p_change')}
        </button>
      </div>

      <div className="glass" style={{display: 'grid', gap: 12, alignContent: 'start'}}>
        <button className="btn g" onClick={onLogout} style={{justifySelf: 'start'}}>
          {t('logout')}
        </button>
        {me.role !== 'admin' && (
          <>
            <p className="mu" style={{margin: 0}}>
            </p>
            
          </>
        )}
      </div>
    </div>
  );
}

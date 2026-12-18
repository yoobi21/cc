import {useEffect, useState} from 'react';
import {api} from '../lib/utils';
import {t} from '../lib/i18n';

// Shows admins whether the database (Firebase) is really connected.
export function DbStatus() {
  const [s, setS] = useState<any>(null);
  useEffect(() => {
    api('status')
      .then(setS)
      .catch(() => setS({ok: false, store: 'firestore', message: t('e_server')}));
  }, []);
  if (!s) return null;
  return (
    <div className="glass" style={{marginBottom: 18, borderColor: s.ok ? undefined : 'var(--cr)'}}>
      <div className="cap">{t('db_title')}</div>
      <b className={s.ok ? 'ok' : 'cr'}>
        ●{' '}
        {s.ok
          ? `${t('db_ok')} · ${s.project} · ${s.users} ${t('db_users')}`
          : t(s.store === 'memory' ? 'db_mem' : 'db_err')}
      </b>
      {!s.ok && (
        <p className="mu" style={{margin: '8px 0 0'}}>
          {s.message} {t('db_help')}
        </p>
      )}
    </div>
  );
}

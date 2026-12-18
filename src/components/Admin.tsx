import {api, PERMS} from '../lib/utils';
import {t} from '../lib/i18n';
import {DbStatus} from './DbStatus';
export function Admin({me, users, reload, toast}: any) {
  const up = async (u: any, b: any) => {
    try {
      await api('users/' + u.id, 'PUT', b);
      toast(t('saved'));
      reload();
    } catch (e: any) {
      toast(t('e_' + e));
    }
  };
  return (
    <>
      <DbStatus />
      <h2 style={{marginBottom: 14}}>{t('users')}</h2>
      <div className="glass sc">
        <table>
          <thead>
            <tr>
              <th className="cap">{t('name')}</th>
              <th className="cap">{t('role')}</th>
              <th className="cap">{t('perms')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u: any) => (
              <tr key={u.id}>
                <td>
                  {u.name}
                  <div className="mu">{u.email}</div>
                </td>
                <td>
                  <select
                    style={{width: 100}}
                    disabled={u.id === me.id}
                    value={u.role}
                    onChange={(e) => up(u, {role: e.target.value})}
                  >
                    <option>user</option>
                    <option>admin</option>
                  </select>
                </td>
                <td>
                  {PERMS.map((p) => (
                    <label
                      key={p}
                      style={{
                        display: 'inline-flex',
                        gap: 6,
                        margin: '0 14px 0 0',
                        alignItems: 'center',
                      }}
                    >
                      <input
                        type="checkbox"
                        style={{width: 'auto'}}
                        disabled={u.role === 'admin'}
                        checked={u.role === 'admin' || u.perms.includes(p)}
                        onChange={(e) =>
                          up(u, {
                            perms: e.target.checked
                              ? [...u.perms, p]
                              : u.perms.filter((x: string) => x !== p),
                          })
                        }
                      />
                      {t(p)}
                    </label>
                  ))}
                </td>
                <td>
                  {u.id !== me.id && (
                    <button
                      className="btn g d"
                      onClick={() => confirm(t('confirm')) && api('users/' + u.id, 'DELETE').then(reload)}
                    >
                      {t('del')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

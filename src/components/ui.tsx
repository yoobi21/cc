import {t} from '../lib/i18n';
export function Modal({children, onSubmit, close}: any) {
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        <div className="row">
          <button type="button" className="btn g" onClick={close}>
            {t('cancel')}
          </button>
          <button className="btn">{t('save')}</button>
        </div>
      </form>
    </div>
  );
}

export const Field = ({l, v, set, ...p}: any) => (
  <label>
    <span className="cap">{l}</span>
    <input value={v ?? ''} onChange={(e) => set(e.target.value)} required {...p} />
  </label>
);

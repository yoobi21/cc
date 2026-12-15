import {BRAND} from '../config/brand';

// Logo (image from /public) with the product name. Size is controlled by --logo-h in global.css.
export function Logo() {
  return (
    <div className="brand">
      <img src={BRAND.logo} alt={BRAND.showName ? '' : BRAND.name} />
      {BRAND.showName && <span className="brand-name">{BRAND.name}</span>}
    </div>
  );
}

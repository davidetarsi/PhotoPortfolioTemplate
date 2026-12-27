import { useId } from 'react';
import { texts } from '../../../../config/texts.config.js';
import { linkAreas } from '../../lib/extensions.js';

const t = texts.admin.site;
/** The name of "in every part of the site". */
export const everywhere = linkAreas.length === 2 ? t.linkAreaBoth : t.linkAreaAll;

/**
 * Where a link shows: in one part of the site or in all of them. Nothing on a site with one part.
 * @param {{area: string|undefined, onChange: (area: string|undefined) => void}} props -
 *   `area` undefined means everywhere.
 */
export function LinkAreaChoice({ area, onChange }) {
  const name = useId();
  if (linkAreas.length === 0) return null;
  return (
    <fieldset className="dash-link-area">
      <legend className="dash-label">{t.linkAreaLabel}</legend>
      <div className="dash-link-area__choices">
        {[...linkAreas, { id: undefined, label: everywhere }].map(({ id, label }) => (
          <label key={label} className="dash-link-area__choice">
            <input type="radio" name={name} checked={area === id} onChange={() => onChange(id)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

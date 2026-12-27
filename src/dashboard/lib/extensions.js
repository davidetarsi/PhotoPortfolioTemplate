/**
 * The areas a fork adds to the dashboard from custom/dashboard.jsx. An area is another part
 * of the site: a switch at the top chooses between the photography and each area, and an
 * area replaces the first sections of the menu (Albums, Categories) with its own.
 */
import { SLUG_RE } from '../../shared/content-rules.js';
import { customDashboard } from './custom-dashboard.js';

/** First segments of the dashboard's own addresses. */
const TAKEN = new Set(['album', 'categories', 'site', 'messages', 'hearts']);
/** The id of the dashboard's own part: the albums. */
export const MAIN_AREA = 'main';

const fail = message => {
  throw new Error(`custom/dashboard.jsx: ${message}`);
};

/**
 * Checks and completes what custom/dashboard.jsx exports.
 * @param {object|undefined} module - The module, or undefined when the file does not exist.
 * @returns {{mainLabel: string|null, areas: Array<object>}}
 */
export function dashboardExtensions(module) {
  if (!module) return { mainLabel: null, areas: [] };
  const config = module.default;
  if (!config || typeof config !== 'object' || !Array.isArray(config.areas))
    fail('must `export default` an object with `areas`, an array.');
  const { areas, mainLabel } = config;
  if (areas.length && (typeof mainLabel !== 'string' || !mainLabel.trim()))
    fail('`mainLabel` is required: the name of the photography part in the switch.');
  const ids = new Set();
  for (const area of areas) {
    const { id, label, sections, routes } = area ?? {};
    if (typeof id !== 'string' || !SLUG_RE.test(id) || TAKEN.has(id) || id === MAIN_AREA)
      fail(`area id ${JSON.stringify(id)} is not valid or is used by the dashboard.`);
    if (ids.has(id)) fail(`area "${id}" is declared twice.`);
    ids.add(id);
    if (typeof label !== 'string' || !label.trim()) fail(`area "${id}" needs a label.`);
    if (!Array.isArray(sections) || sections.length === 0) fail(`area "${id}" needs at least one section.`);
    if (!Array.isArray(routes) || routes.length === 0) fail(`area "${id}" needs its routes.`);
    // Its addresses all start with its id: the address alone tells the area.
    for (const path of [...sections, ...routes].map(item => String(item?.path)))
      if (!isUnder(path.startsWith('/') ? path : `/${path}`, id))
        fail(`area "${id}": the address "${path}" must start with "/${id}".`);
  }
  return { mainLabel: mainLabel ?? null, areas };
}

const isUnder = (pathname, id) => pathname === `/${id}` || pathname.startsWith(`/${id}/`);

/**
 * The area an address belongs to: an area's id, MAIN_AREA, or null for the sections every
 * area shares (Site, Messages, Hearts), which keep the area chosen before.
 * @param {string} pathname
 * @param {Array<{id: string}>} areas
 */
export function areaAt(pathname, areas) {
  const area = areas.find(({ id }) => isUnder(pathname, id));
  if (area) return area.id;
  return pathname === '/' || isUnder(pathname, 'album') || isUnder(pathname, 'categories') ? MAIN_AREA : null;
}

export const extensions = dashboardExtensions(customDashboard);

/** The parts of the site a link can be shown in, `[{ id, label }]`: none when there is only one. */
export const linkAreas = extensions.areas.length
  ? [
      { id: MAIN_AREA, label: extensions.mainLabel },
      ...extensions.areas.map(({ id, label }) => ({ id, label })),
    ]
  : [];

/** The area that shows a collection, to name its changes and problems; undefined for the site's own. */
export const areaOfCollection = collection =>
  collection ? extensions.areas.find(area => area.collection === collection) : undefined;

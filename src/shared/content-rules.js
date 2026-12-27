/**
 * Validation rules shared across Worker (write validation), public site (read validation),
 * and admin dashboard (naming and slug generation). Single source of truth.
 */

export const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Paths the template answers before the Worker's album branch: the one list that routing
 * (Worker, Vite dev server) and reservations (dashboard, custom pages) derive from.
 */
export const TEMPLATE_ROUTES = Object.freeze({
  // Served by the Worker from a static file with another name.
  pages: Object.freeze({ '/about': '/about.html', '/admin': '/admin.html' }),
  // Built files that Workers Static Assets serves before the Worker runs:
  // /album is album.html itself, /index answers 307 → /.
  builtFiles: Object.freeze(['/album', '/index']),
  // Worker API routes and Vite build output.
  prefixes: Object.freeze(['/api', '/assets']),
});

/**
 * First path segments taken by the template. Refused for NEW names only: the dashboard
 * when it creates an album, and custom/pages.config.js. Not checked when reading or
 * saving albums.json: an existing album with one of these slugs keeps working in the
 * dashboard, and on the public site the template route wins.
 */
export const RESERVED_SLUGS = Object.freeze(
  [...Object.keys(TEMPLATE_ROUTES.pages), ...TEMPLATE_ROUTES.builtFiles, ...TEMPLATE_ROUTES.prefixes]
    .map(path => path.split('/')[1])
    .sort(),
);

// Legacy photo names uploaded by upload.js contain uppercase letters; the server accepts them.
export const PHOTO_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.webp$/;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/**
 * Texts of config/texts.config.js that the dashboard may override, saved in site.json
 * under `texts` and merged by mergeTexts(). Adding a key here makes it editable.
 */
export const EDITABLE_TEXT_KEYS = Object.freeze([
  'landing.albumsSectionHeading',
  'about.heading',
  'about.body',
  'about.form.successMessage',
]);
export const MAX_TEXT_LENGTH = 500;
export const MAX_LINKS = 12;
export const MAX_LINK_LABEL = 40;
/** Albums shown as featured at most, site-wide. */
export const MAX_FEATURED_ALBUMS = 5;
/** Category markers: one per category, so also the most categories there can be. */
export const CATEGORY_MARKERS = 8;
export const MAX_CATEGORY_TITLE = 60;
const LINK_URL_RE = /^(https:\/\/[^\s]+|mailto:[^\s]+)$/;

/** Whether an address can be a site link: https:// or mailto:, without spaces. */
export const isLinkUrl = url => typeof url === 'string' && LINK_URL_RE.test(url);

/**
 * Values of the `data-field` attribute that the dashboard's preview can update and focus:
 * the site's name, bio and links, and every editable text as `texts.<key>`.
 */
export const PREVIEW_FIELDS = Object.freeze([
  'site.name',
  'site.bio',
  'site.links',
  ...EDITABLE_TEXT_KEYS.map(key => `texts.${key}`),
]);

/**
 * Converts a title into a URL-safe slug.
 * @param {string} title - The title to slugify.
 * @returns {string} The slugified version: lowercase, hyphen-separated, no special chars.
 */
export function slugifyTitle(title) {
  return String(title)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const fail = error => ({ ok: false, error });
const OK = { ok: true };
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isPhotoName = v => typeof v === 'string' && PHOTO_NAME_RE.test(v);

/**
 * Validates the structure of site metadata (name, bio, hero image, links, page texts).
 * @param {unknown} data - The site configuration object to validate.
 * @returns {{ok: true} | {ok: false, error: string}} Validation result.
 */
export function validateSiteShape(data) {
  if (!isObj(data)) return fail('site: not an object');
  if (typeof data.name !== 'string' || !data.name.trim()) return fail('site.name is required');
  if (typeof data.bio !== 'string') return fail('site.bio must be a string');
  if (data.hero !== null) {
    if (!isObj(data.hero)) return fail('site.hero must be null or an object');
    if (typeof data.hero.album !== 'string' || !SLUG_RE.test(data.hero.album))
      return fail('site.hero.album is invalid');
    if (!isPhotoName(data.hero.name)) return fail('site.hero.name is invalid');
  }
  // Legacy shape, still written by the current dashboard until plan 4 replaces it.
  if (data.social !== undefined) {
    if (!isObj(data.social)) return fail('site.social must be an object');
    for (const v of Object.values(data.social)) {
      if (typeof v !== 'string') return fail('site.social: values must be strings');
    }
  }
  if (data.links !== undefined) {
    if (!Array.isArray(data.links)) return fail('site.links must be an array');
    if (data.links.length > MAX_LINKS) return fail(`site.links: at most ${MAX_LINKS} links`);
    for (const link of data.links) {
      if (!isObj(link)) return fail('site.links: each link must be an object');
      if (!isLinkUrl(link.url)) {
        return fail(`site.links: "${link.url}" must start with https:// or mailto:`);
      }
      if (
        link.label !== undefined &&
        (typeof link.label !== 'string' || link.label.length > MAX_LINK_LABEL)
      ) {
        return fail(`site.links: label must be a string of at most ${MAX_LINK_LABEL} characters`);
      }
      if (link.area !== undefined && (typeof link.area !== 'string' || !SLUG_RE.test(link.area)))
        return fail('site.links: area is invalid');
    }
  }
  if (data.texts !== undefined) {
    if (!isObj(data.texts)) return fail('site.texts must be an object');
    for (const [key, value] of Object.entries(data.texts)) {
      if (!EDITABLE_TEXT_KEYS.includes(key))
        return fail(`site.texts: "${key}" cannot be edited from the dashboard`);
      if (typeof value !== 'string' || value.length > MAX_TEXT_LENGTH) {
        return fail(`site.texts: "${key}" must be a string of at most ${MAX_TEXT_LENGTH} characters`);
      }
    }
  }
  return OK;
}

/**
 * Validates the structure of the albums collection.
 * Ensures slugs are valid and unique and all required fields are present. Reserved slugs are not checked here: see RESERVED_SLUGS.
 * @param {unknown} data - The albums configuration object to validate.
 * @returns {{ok: true} | {ok: false, error: string}} Validation result.
 */
export function validateAlbumsShape(data) {
  if (!isObj(data) || !Array.isArray(data.albums)) return fail('albums: invalid shape');
  // null (a hand-edited file) means no categories, like a missing field.
  const categories = validateCategories(data.categories ?? []);
  if (!categories.ok) return categories;
  const seen = new Set();
  let featured = 0;
  for (const a of data.albums) {
    if (!isObj(a)) return fail('albums: entry is not an object');
    if (typeof a.slug !== 'string' || !SLUG_RE.test(a.slug)) return fail(`invalid slug: "${a?.slug}"`);
    if (seen.has(a.slug)) return fail(`duplicate slug: "${a.slug}"`);
    seen.add(a.slug);
    if (typeof a.title !== 'string' || !a.title.trim()) return fail(`title is required for "${a.slug}"`);
    if (typeof a.description !== 'string') return fail(`description must be a string for "${a.slug}"`);
    if (a.coverName !== null && !isPhotoName(a.coverName))
      return fail(`coverName is invalid for "${a.slug}"`);
    // Optional, written by the publication: both sides of the cover, in pixels.
    const size = [a.coverWidth, a.coverHeight].filter(side => side !== undefined && side !== null);
    if (
      size.length &&
      (size.length < 2 || !a.coverName || !size.every(side => Number.isInteger(side) && side > 0))
    )
      return fail(`cover size is invalid for "${a.slug}"`);
    if (a.category !== undefined && a.category !== null && !categories.slugs.has(a.category))
      return fail(`category of "${a.slug}" does not exist`);
    if (a.featured !== undefined && typeof a.featured !== 'boolean')
      return fail(`featured must be a boolean for "${a.slug}"`);
    if (a.featured) featured += 1;
  }
  if (featured > MAX_FEATURED_ALBUMS) return fail(`at most ${MAX_FEATURED_ALBUMS} featured albums`);
  return OK;
}

/**
 * Checks the optional category list of albums.json.
 * @param {unknown} categories
 * @returns {{ok: true, slugs: Set<string>} | {ok: false, error: string}}
 */
function validateCategories(categories = []) {
  if (!Array.isArray(categories)) return fail('categories: invalid shape');
  if (categories.length > CATEGORY_MARKERS) return fail(`at most ${CATEGORY_MARKERS} categories`);
  const slugs = new Set();
  const markers = new Set();
  for (const c of categories) {
    if (!isObj(c)) return fail('categories: entry is not an object');
    if (typeof c.slug !== 'string' || !SLUG_RE.test(c.slug))
      return fail(`invalid category slug: "${c?.slug}"`);
    if (slugs.has(c.slug)) return fail(`duplicate category slug: "${c.slug}"`);
    slugs.add(c.slug);
    if (typeof c.title !== 'string' || !c.title.trim() || c.title.length > MAX_CATEGORY_TITLE)
      return fail(`category title is invalid for "${c.slug}"`);
    if (!Number.isInteger(c.marker) || c.marker < 1 || c.marker > CATEGORY_MARKERS || markers.has(c.marker))
      return fail(`category marker is invalid for "${c.slug}"`);
    markers.add(c.marker);
  }
  return { ok: true, slugs };
}

/**
 * Validates the structure of the photo manifest (list of uploaded photos with metadata).
 * Ensures names are unique and dimensions are valid.
 * @param {unknown} data - The manifest array to validate.
 * @returns {{ok: true} | {ok: false, error: string}} Validation result.
 */
export function validateManifestShape(data) {
  if (!Array.isArray(data)) return fail('manifest: not an array');
  const seen = new Set();
  for (const e of data) {
    if (!isObj(e)) return fail('manifest: entry is not an object');
    if (!isPhotoName(e.name)) return fail(`manifest: invalid name "${e?.name}"`);
    if (seen.has(e.name)) return fail(`manifest: duplicate name "${e.name}"`);
    seen.add(e.name);
    if (!Number.isFinite(e.width) || e.width <= 0) return fail(`manifest: invalid width for "${e.name}"`);
    if (!Number.isFinite(e.height) || e.height <= 0) return fail(`manifest: invalid height for "${e.name}"`);
    if (e.capturedAt !== undefined && !Number.isFinite(e.capturedAt))
      return fail(`manifest: invalid capturedAt for "${e.name}"`);
    if (e.uploadedAt !== undefined && !Number.isFinite(e.uploadedAt))
      return fail(`manifest: invalid uploadedAt for "${e.name}"`);
    // The local file a photo was uploaded from, normalized: how a folder finds it again.
    if (e.source !== undefined && !isPhotoName(e.source))
      return fail(`manifest: invalid source for "${e.name}"`);
    // The photos a replacement stands for, until its publication moves their hearts to it.
    if (e.replaces !== undefined && !(Array.isArray(e.replaces) && e.replaces.every(isPhotoName)))
      return fail(`manifest: invalid replaces for "${e.name}"`);
  }
  return OK;
}

/**
 * Validates the structure of the runtime configuration (R2 URL and Turnstile sitekey).
 * @param {unknown} data - The configuration object to validate.
 * @returns {{ok: true} | {ok: false, error: string}} Validation result.
 */
export function validateConfigShape(data) {
  if (!isObj(data)) return fail('config: not an object');
  if (typeof data.r2PublicUrl !== 'string' || !data.r2PublicUrl.trim()) {
    return fail('config.r2PublicUrl must be a non-empty string');
  }
  if (data.turnstileSitekey !== null && data.turnstileSitekey !== undefined) {
    if (typeof data.turnstileSitekey !== 'string')
      return fail('config.turnstileSitekey must be a string or null');
  }
  return OK;
}

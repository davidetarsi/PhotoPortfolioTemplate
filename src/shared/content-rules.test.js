import { describe, it, expect } from 'vitest';
import {
  SLUG_RE,
  RESERVED_SLUGS,
  TEMPLATE_ROUTES,
  PHOTO_NAME_RE,
  MAX_PHOTO_BYTES,
  slugifyTitle,
  validateSiteShape,
  validateAlbumsShape,
  MAX_FEATURED_ALBUMS,
  CATEGORY_MARKERS,
  validateManifestShape,
  validateConfigShape,
  isLinkUrl,
} from './content-rules.js';

describe('regex e costanti', () => {
  it('SLUG_RE accetta slug validi e rifiuta gli invalidi', () => {
    expect(SLUG_RE.test('sport')).toBe(true);
    expect(SLUG_RE.test('around-the-world')).toBe(true);
    expect(SLUG_RE.test('-inizio')).toBe(false);
    expect(SLUG_RE.test('Maiuscole')).toBe(false);
    expect(SLUG_RE.test('con spazi')).toBe(false);
    expect(SLUG_RE.test('')).toBe(false);
  });

  it('RESERVED_SLUGS deriva dai primi segmenti di TEMPLATE_ROUTES', () => {
    expect(RESERVED_SLUGS).toEqual(['about', 'admin', 'album', 'api', 'assets', 'index']);
    expect(TEMPLATE_ROUTES.pages).toEqual({ '/about': '/about.html', '/admin': '/admin.html' });
  });

  it('PHOTO_NAME_RE accetta nomi legacy con maiuscole e rifiuta path traversal', () => {
    expect(PHOTO_NAME_RE.test('4x5-crop-IMG_8689-.webp')).toBe(true);
    expect(PHOTO_NAME_RE.test('foto.webp')).toBe(true);
    expect(PHOTO_NAME_RE.test('../evil.webp')).toBe(false);
    expect(PHOTO_NAME_RE.test('foto.jpg')).toBe(false);
    expect(PHOTO_NAME_RE.test('.hidden.webp')).toBe(false);
    expect(PHOTO_NAME_RE.test('a/b.webp')).toBe(false);
  });

  it('MAX_PHOTO_BYTES è 10MB', () => expect(MAX_PHOTO_BYTES).toBe(10 * 1024 * 1024));
});

describe('slugifyTitle', () => {
  it('normalizza titoli in slug validi', () => {
    expect(slugifyTitle('Around the World')).toBe('around-the-world');
    expect(slugifyTitle('  Città & Notte!  ')).toBe('citt-notte');
    expect(slugifyTitle('---')).toBe('');
  });
});

describe('validateSiteShape', () => {
  const ok = { name: 'Davide', bio: '', hero: null, social: {} };
  it('accetta shape valida (hero null e hero valorizzato)', () => {
    expect(validateSiteShape(ok).ok).toBe(true);
    expect(validateSiteShape({ ...ok, hero: { album: 'sport', name: 'a.webp' } }).ok).toBe(true);
  });
  it('rifiuta name vuoto, hero malformato, social non-oggetto', () => {
    expect(validateSiteShape({ ...ok, name: ' ' }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, hero: { album: 'BAD SLUG', name: 'a.webp' } }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, hero: { album: 'sport', name: 'a.jpg' } }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, social: [] }).ok).toBe(false);
    expect(validateSiteShape(null).ok).toBe(false);
  });
  it('accepts links and page texts; social becomes optional', () => {
    const { social: _, ...noSocial } = ok;
    expect(validateSiteShape(noSocial).ok).toBe(true);
    expect(
      validateSiteShape({
        ...noSocial,
        links: [{ url: 'https://instagram.com/x' }, { url: 'mailto:a@b.c', label: 'Scrivimi' }],
        texts: { 'about.heading': 'Scrivimi', 'landing.albumsSectionHeading': 'Album' },
      }).ok,
    ).toBe(true);
  });
  it('accepts the area of a link, and refuses one that is not a slug', () => {
    const withArea = area => validateSiteShape({ ...ok, links: [{ url: 'https://x.y', area }] }).ok;
    expect(withArea('main')).toBe(true);
    expect(withArea('')).toBe(false);
    expect(withArea('Not A Slug')).toBe(false);
    expect(withArea(['main'])).toBe(false);
  });

  it('rejects bad links', () => {
    expect(validateSiteShape({ ...ok, links: {} }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, links: [{ url: 'http://insecure.example' }] }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, links: [{ url: 'javascript:alert(1)' }] }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, links: [{ url: 'https://x.y', label: 'x'.repeat(41) }] }).ok).toBe(
      false,
    );
    expect(
      validateSiteShape({ ...ok, links: Array.from({ length: 13 }, () => ({ url: 'https://x.y' })) }).ok,
    ).toBe(false);
  });
  it('rejects texts that are not editable or too long', () => {
    expect(validateSiteShape({ ...ok, texts: { 'nav.homeLabel': 'Casa' } }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, texts: { 'about.body': 'x'.repeat(501) } }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, texts: { 'about.body': 3 } }).ok).toBe(false);
    expect(validateSiteShape({ ...ok, texts: [] }).ok).toBe(false);
  });
});

describe('validateAlbumsShape', () => {
  const album = { slug: 'sport', title: 'Sport', description: '', coverName: null };
  it('accetta lista valida (anche vuota) e coverName string o null', () => {
    expect(validateAlbumsShape({ albums: [] }).ok).toBe(true);
    expect(validateAlbumsShape({ albums: [album] }).ok).toBe(true);
    expect(validateAlbumsShape({ albums: [{ ...album, coverName: 'a.webp' }] }).ok).toBe(true);
  });
  it('accetta uno slug riservato: sul sito vince la rotta del template, la lista resta valida', () => {
    expect(
      validateAlbumsShape({
        albums: [
          { ...album, slug: 'admin' },
          { ...album, slug: 'index' },
        ],
      }).ok,
    ).toBe(true);
  });
  it('rifiuta duplicati, title vuoto, coverName invalido', () => {
    expect(validateAlbumsShape({ albums: [album, album] }).ok).toBe(false);
    expect(validateAlbumsShape({ albums: [{ ...album, title: '' }] }).ok).toBe(false);
    expect(validateAlbumsShape({ albums: [{ ...album, coverName: 'a.jpg' }] }).ok).toBe(false);
    expect(validateAlbumsShape({}).ok).toBe(false);
    expect(validateAlbumsShape({ albums: 'no' }).ok).toBe(false);
  });
});

describe('validateManifestShape', () => {
  it('accetta un source facoltativo che segue la regola dei nomi delle foto', () => {
    const base = { name: 'a.webp', width: 1, height: 1 };
    expect(validateManifestShape([{ ...base, source: 'a.webp' }]).ok).toBe(true);
    const bad = validateManifestShape([{ ...base, source: '../x' }]);
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('invalid source');
    expect(validateManifestShape([{ ...base, source: 3 }]).ok).toBe(false);
  });
  it('accetta replaces facoltativo: un elenco di nomi di foto', () => {
    const base = { name: 'a-2.webp', width: 1, height: 1 };
    expect(validateManifestShape([{ ...base, replaces: ['a.webp'] }]).ok).toBe(true);
    const bad = validateManifestShape([{ ...base, replaces: ['../x'] }]);
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('invalid replaces');
    expect(validateManifestShape([{ ...base, replaces: 'a.webp' }]).ok).toBe(false);
  });
  const entry = { name: 'a.webp', width: 100, height: 200 };
  it('accetta array valido (anche vuoto)', () => {
    expect(validateManifestShape([]).ok).toBe(true);
    expect(validateManifestShape([entry]).ok).toBe(true);
  });
  it('rifiuta dimensioni non finite/negative, nomi invalidi o duplicati, non-array', () => {
    expect(validateManifestShape([{ ...entry, width: 0 }]).ok).toBe(false);
    expect(validateManifestShape([{ ...entry, height: NaN }]).ok).toBe(false);
    expect(validateManifestShape([{ ...entry, name: 'a.jpg' }]).ok).toBe(false);
    expect(validateManifestShape([entry, entry]).ok).toBe(false);
    expect(validateManifestShape({}).ok).toBe(false);
  });
  it('accetta capturedAt/uploadedAt opzionali, se presenti devono essere numeri finiti', () => {
    expect(validateManifestShape([{ ...entry, capturedAt: 1700000000000 }]).ok).toBe(true);
    expect(validateManifestShape([{ ...entry, uploadedAt: 1700000000000 }]).ok).toBe(true);
    expect(
      validateManifestShape([{ ...entry, capturedAt: 1700000000000, uploadedAt: 1700000000001 }]).ok,
    ).toBe(true);
    expect(validateManifestShape([entry]).ok).toBe(true); // nessuno dei due: ok comunque (retrocompatibilità)
  });
  it('rifiuta capturedAt/uploadedAt non numerici quando presenti', () => {
    expect(validateManifestShape([{ ...entry, capturedAt: 'ieri' }]).ok).toBe(false);
    expect(validateManifestShape([{ ...entry, uploadedAt: NaN }]).ok).toBe(false);
  });
});

describe('validateConfigShape', () => {
  it('accetta un r2PublicUrl stringa non vuota', () => {
    expect(validateConfigShape({ r2PublicUrl: 'https://pub-x.r2.dev' }).ok).toBe(true);
  });
  it('rifiuta null, stringa vuota/spazi, non-stringa, o oggetto non valido', () => {
    expect(validateConfigShape({ r2PublicUrl: null }).ok).toBe(false);
    expect(validateConfigShape({ r2PublicUrl: '' }).ok).toBe(false);
    expect(validateConfigShape({ r2PublicUrl: '   ' }).ok).toBe(false);
    expect(validateConfigShape({ r2PublicUrl: 42 }).ok).toBe(false);
    expect(validateConfigShape(null).ok).toBe(false);
    expect(validateConfigShape({}).ok).toBe(false);
  });
});

describe('isLinkUrl', () => {
  it('accepts https:// and mailto: without spaces, as the site validator does', () => {
    expect(isLinkUrl('https://instagram.com/x')).toBe(true);
    expect(isLinkUrl('mailto:a@b.c')).toBe(true);
    expect(isLinkUrl('http://x.com')).toBe(false);
    expect(isLinkUrl('https://a b')).toBe(false);
    expect(isLinkUrl(undefined)).toBe(false);
  });
});

describe('validateAlbumsShape — categories', () => {
  const album = { slug: 'calcio', title: 'Calcio', description: '', coverName: null };
  const sport = { slug: 'sport', title: 'Sport', marker: 1 };
  const viaggi = { slug: 'viaggi', title: 'Viaggi', marker: 2 };
  const featured = n =>
    Array.from({ length: n }, (_, i) => ({ ...album, slug: `album-${i}`, featured: true }));

  it('exposes the limits', () => {
    expect(MAX_FEATURED_ALBUMS).toBe(5);
    expect(CATEGORY_MARKERS).toBe(8);
  });

  it('accepts albums.json without categories', () => {
    expect(validateAlbumsShape({ albums: [album] }).ok).toBe(true);
  });

  it('reads "categories": null as no categories', () => {
    expect(validateAlbumsShape({ categories: null, albums: [album] }).ok).toBe(true);
  });

  it('accepts categories, a category per album and featured flags', () => {
    const data = {
      categories: [sport, viaggi],
      albums: [
        { ...album, category: 'sport', featured: true },
        { ...album, slug: 'notte' },
      ],
    };
    expect(validateAlbumsShape(data)).toEqual({ ok: true });
  });

  it('accepts category: null', () => {
    expect(validateAlbumsShape({ categories: [sport], albums: [{ ...album, category: null }] }).ok).toBe(
      true,
    );
  });

  it('rejects categories that are not an array', () => {
    expect(validateAlbumsShape({ categories: {}, albums: [] }).ok).toBe(false);
  });

  it('rejects a duplicate or invalid category slug', () => {
    const duplicate = validateAlbumsShape({ categories: [sport, { ...viaggi, slug: 'sport' }], albums: [] });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.error).toContain('category');
    expect(validateAlbumsShape({ categories: [{ ...sport, slug: 'Sport!' }], albums: [] }).ok).toBe(false);
  });

  it('rejects an empty or overlong category title', () => {
    expect(validateAlbumsShape({ categories: [{ ...sport, title: '  ' }], albums: [] }).ok).toBe(false);
    expect(validateAlbumsShape({ categories: [{ ...sport, title: 'a'.repeat(61) }], albums: [] }).ok).toBe(
      false,
    );
  });

  it('rejects a marker outside 1–8 or used twice', () => {
    for (const marker of [0, 9, 1.5, '1', null]) {
      expect(validateAlbumsShape({ categories: [{ ...sport, marker }], albums: [] }).ok).toBe(false);
    }
    expect(validateAlbumsShape({ categories: [sport, { ...viaggi, marker: 1 }], albums: [] }).ok).toBe(false);
  });

  it('rejects more than 8 categories', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({
      slug: `c${i}`,
      title: `C${i}`,
      marker: (i % 8) + 1,
    }));
    expect(validateAlbumsShape({ categories: nine, albums: [] }).ok).toBe(false);
  });

  it('rejects an album whose category does not exist', () => {
    const result = validateAlbumsShape({ categories: [sport], albums: [{ ...album, category: 'eventi' }] });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('calcio');
  });

  it('rejects a non-boolean featured', () => {
    expect(validateAlbumsShape({ albums: [{ ...album, featured: 'yes' }] }).ok).toBe(false);
  });

  it('accepts 5 featured albums and rejects 6', () => {
    expect(validateAlbumsShape({ albums: featured(5) }).ok).toBe(true);
    expect(validateAlbumsShape({ albums: featured(6) }).ok).toBe(false);
  });
});

describe('validateAlbumsShape — cover size', () => {
  const album = { slug: 'notte', title: 'Notte', description: '', coverName: 'a.webp' };

  it('accepts the cover size as two positive integers, or none', () => {
    expect(validateAlbumsShape({ albums: [{ ...album, coverWidth: 1000, coverHeight: 1500 }] }).ok).toBe(
      true,
    );
    expect(validateAlbumsShape({ albums: [{ ...album, coverWidth: null, coverHeight: null }] }).ok).toBe(
      true,
    );
    expect(validateAlbumsShape({ albums: [album] }).ok).toBe(true);
  });

  it('rejects a size that is not a positive integer, half a size, or a size without a cover', () => {
    for (const size of [
      { coverWidth: 0, coverHeight: 10 },
      { coverWidth: 10.5, coverHeight: 10 },
      { coverWidth: '10', coverHeight: 10 },
      { coverWidth: 10, coverHeight: -1 },
      { coverWidth: 10 },
      { coverHeight: 10, coverWidth: null },
    ])
      expect(validateAlbumsShape({ albums: [{ ...album, ...size }] }).ok).toBe(false);
    expect(
      validateAlbumsShape({ albums: [{ ...album, coverName: null, coverWidth: 10, coverHeight: 10 }] }).ok,
    ).toBe(false);
  });
});

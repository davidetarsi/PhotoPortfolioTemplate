import { afterEach, describe, expect, it } from 'vitest';
import { keepCustomThemeLast } from './custom-theme.js';

afterEach(() => {
  document.head.innerHTML = '';
});

describe('lazy custom theme order', () => {
  it('puts the theme after CSS added by a lazy slot, and drops the old link only once the new one is in', () => {
    // Moving the link itself makes the browser drop its sheet and load it again: for a moment the
    // page had no theme at all, and the chart flashed black (Davide, 14/12/2026).
    document.head.innerHTML = `
      <link rel="stylesheet" href="/assets/base.css">
      <link rel="stylesheet" href="/assets/theme.css" data-custom-theme>
      <link rel="stylesheet" href="/assets/lazy.css">
    `;
    const original = document.querySelector('link[data-custom-theme]');

    keepCustomThemeLast();

    const hrefs = () =>
      [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => link.getAttribute('href'));
    expect(original.isConnected).toBe(true);
    expect(hrefs()).toEqual([
      '/assets/base.css',
      '/assets/theme.css',
      '/assets/lazy.css',
      '/assets/theme.css',
    ]);

    document.querySelectorAll('link[data-custom-theme]')[1].dispatchEvent(new Event('load'));

    expect(original.isConnected).toBe(false);
    expect(hrefs()).toEqual(['/assets/base.css', '/assets/lazy.css', '/assets/theme.css']);
    expect(document.querySelectorAll('link[data-custom-theme]')).toHaveLength(1);
  });

  it('keeps the old theme link when the new one fails to load, so the page never loses its theme', () => {
    document.head.innerHTML = `
      <link rel="stylesheet" href="/assets/theme.css" data-custom-theme>
      <link rel="stylesheet" href="/assets/lazy.css">
    `;
    const original = document.querySelector('link[data-custom-theme]');

    keepCustomThemeLast();
    const copy = document.querySelectorAll('link[data-custom-theme]')[1];
    copy.dispatchEvent(new Event('error'));

    expect(original.isConnected).toBe(true);
    expect(copy.isConnected).toBe(false);
  });

  it('adds one copy only when called again before the copy has loaded', () => {
    document.head.innerHTML = `
      <link rel="stylesheet" href="/assets/theme.css" data-custom-theme>
      <link rel="stylesheet" href="/assets/lazy.css">
    `;

    keepCustomThemeLast();
    keepCustomThemeLast();

    expect(document.querySelectorAll('link[data-custom-theme]')).toHaveLength(2);
  });

  it('leaves the theme link in place when it is already the last stylesheet', () => {
    document.head.innerHTML = `
      <link rel="stylesheet" href="/assets/base.css">
      <link rel="stylesheet" href="/assets/theme.css" data-custom-theme>
      <link rel="modulepreload" href="/assets/lazy.js">
    `;
    const observer = new MutationObserver(() => {});
    observer.observe(document.head, { childList: true });

    keepCustomThemeLast();

    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  });

  it('moves the theme after a style element injected in development', () => {
    document.head.innerHTML = `
      <link rel="stylesheet" href="/custom/theme.css" data-custom-theme>
      <style data-vite-dev-id="/custom/photo-grid/grid.css">.grid {}</style>
    `;

    keepCustomThemeLast();

    const sheets = [...document.querySelectorAll('link[rel="stylesheet"], style')];
    expect(sheets.at(-1).hasAttribute('data-custom-theme')).toBe(true);
  });

  it('does nothing when no custom theme link exists', () => {
    document.head.innerHTML = '<link rel="stylesheet" href="/assets/base.css">';

    expect(() => keepCustomThemeLast()).not.toThrow();
    expect(document.head.querySelectorAll('link')).toHaveLength(1);
  });
});

import { resolve } from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { configDefaults } from 'vitest/config';
import { readFileSync, existsSync } from 'fs';
import { pathToFileURL } from 'url';
import { siteConfig } from './config/site.config.js';
import { injectSiteMeta } from './src/build/injectSiteMeta.js';
import { buildHeaders } from './src/build/buildHeaders.js';
import { createDevRouteFallback } from './src/build/devRouteFallback.js';
import { createCustomThemePlugins, customThemeRollupInput } from './src/build/customTheme.js';
import { customPageInputs, validateCustomPages } from './src/build/customPages.js';
import { customPagesPlugin } from './src/build/customPagesPlugin.js';
import { isExpectedBuildWarning } from './src/build/buildWarnings.js';
import { injectPublicPageSeo } from './src/build/publicPageSeo.js';
import { validatePublicSiteOrigin } from './src/shared/public-site-origin.js';
import { sitemapPathsPlugin } from './src/build/sitemapPaths.js';
import { pageHeadsPlugin } from './src/build/pageHeads.js';
import { wranglerConfigPath } from './src/build/wranglerConfigPath.js';
import { createFontsPlugin } from './src/build/fontsPlugin.js';
import { createAdminThemePlugin } from './src/build/adminTheme.js';
import { fonts } from './theme/fonts.js';

// Letto una volta: serve sia al meta og:image sia alla CSP, e leggerlo due
// volte aprirebbe la porta a due valori diversi nello stesso build.
// Il template non contiene wrangler.json: senza, si legge wrangler.example.json, i cui
// segnaposto fermano la build di produzione e passano solo con ALLOW_PLACEHOLDER_CSP=1.
const wranglerConfig = JSON.parse(readFileSync(wranglerConfigPath(existsSync), 'utf8'));
const r2PublicUrl = wranglerConfig?.vars?.R2_PUBLIC_URL ?? '';
// Opt-in: canonical URLs, og:url and /sitemap.xml need the public origin of the site.
const publicSiteOrigin = validatePublicSiteOrigin(process.env.PUBLIC_SITE_ORIGIN);

// Pagine aggiuntive del fork, facoltative: il template non spedisce mai custom/pages.config.js.
// Un errore di configurazione ferma subito build, dev e test, con il nome del file.
const customPagesFile = resolve(import.meta.dirname, 'custom/pages.config.js');
const customPages = existsSync(customPagesFile)
  ? validateCustomPages((await import(pathToFileURL(customPagesFile).href)).default, {
      fileExists: path => existsSync(resolve(import.meta.dirname, path)),
    })
  : [];

const devRouteFallbackPlugin = () => ({
  name: 'dev-route-fallback',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use(createDevRouteFallback({ customPages }));
  },
});

// Sostituisce i placeholder {{SITE_*}} negli HTML a build time (e in dev),
// così titolo e Open Graph sono nell'HTML statico visibile ai crawler social.
const publicPathForHtml = context => {
  const candidates = [context?.filename, context?.path].filter(value => typeof value === 'string');
  const normalized = candidates.map(value => value.replaceAll('\\', '/'));
  const singlePage = customPages.find(
    page =>
      page.kind === 'single' &&
      normalized.some(
        value => value === `/${page.html}` || value.endsWith(`/${page.html}`) || value === page.path,
      ),
  );
  if (singlePage) return singlePage.path;
  if (
    normalized.some(
      value =>
        value === '/' ||
        value === '/index.html' ||
        value === resolve(import.meta.dirname, 'index.html').replaceAll('\\', '/'),
    )
  )
    return '/';
  if (
    normalized.some(
      value =>
        value === '/about' ||
        value === '/about.html' ||
        value === resolve(import.meta.dirname, 'about.html').replaceAll('\\', '/'),
    )
  )
    return '/about';
  return null;
};

const siteMetaPlugin = () => ({
  name: 'site-meta',
  transformIndexHtml: {
    order: 'pre',
    handler: (html, context) => {
      const withSiteMeta = injectSiteMeta(html, siteConfig, r2PublicUrl);
      const path = publicPathForHtml(context);
      return path === null
        ? withSiteMeta
        : injectPublicPageSeo(withSiteMeta, { origin: publicSiteOrigin, path });
    },
  },
});

// Genera dist/_headers dalle origini R2 di wrangler.json, invece di tenere
// il file statico allineato a mano (audit di luglio, punto 2).
const headersPlugin = () => ({
  name: 'generate-headers',
  apply: 'build',
  generateBundle() {
    // ALLOW_PLACEHOLDER_CSP=1 serve solo a verificare che il template
    // compili prima che qualcuno ci metta i propri valori. Mai in un deploy.
    this.emitFile({
      type: 'asset',
      fileName: '_headers',
      source: buildHeaders(wranglerConfig, {
        allowPlaceholders: process.env.ALLOW_PLACEHOLDER_CSP === '1',
        googleFonts: Boolean(fonts.googleFontsUrl),
        cloudflareAnalytics: Boolean(siteConfig.analytics?.cloudflareToken?.trim()),
      }),
    });
  },
});

export default defineConfig({
  plugins: [
    react(),
    devRouteFallbackPlugin(),
    siteMetaPlugin(),
    createFontsPlugin(fonts),
    createAdminThemePlugin({ root: import.meta.dirname }),
    ...createCustomThemePlugins({
      root: import.meta.dirname,
      publicPages: customPages.map(page => page.html),
    }),
    customPagesPlugin(customPages, { publicSiteOrigin }),
    sitemapPathsPlugin(customPages),
    pageHeadsPlugin(customPages, { root: import.meta.dirname }),
    headersPlugin(),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/dashboard/test-setup.js'],
    exclude: [...configDefaults.exclude, '**/.worktrees/**'],
  },
  build: {
    modulePreload: { polyfill: false },
    rollupOptions: {
      // Nasconde solo l'avviso atteso sull'import dinamico del registro degli slot
      // (vedi src/build/buildWarnings.js); ogni altro avviso resta visibile.
      onwarn(warning, warn) {
        if (!isExpectedBuildWarning(warning)) warn(warning);
      },
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        album: resolve(import.meta.dirname, 'album.html'),
        about: resolve(import.meta.dirname, 'about.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
        ...customThemeRollupInput(resolve(import.meta.dirname, 'custom/theme.css')),
        ...customPageInputs(customPages, path => resolve(import.meta.dirname, path)),
      },
      output: {
        // React in a chunk of its own, with a stable name: shared by the dashboard and any
        // React custom page, cached once, instead of riding in whichever chunk Rollup picks.
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
        },
      },
    },
  },
});

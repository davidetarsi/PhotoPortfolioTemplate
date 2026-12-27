# Updating your site from the template

You forked this template and made it your site. The template keeps moving — bug fixes, new
features, security changes. This is how you pull those in without losing your own
configuration.

## Your configuration stays yours

The template ships only `wrangler.example.json`. Your fork commits its own `wrangler.json`, and a merge from `upstream` never touches it. When an update adds a key to `wrangler.example.json` — the notes under "When an update changes behaviour" say so — run `npm run infra:sync` again, or copy the new key across by hand.

### Forks created before 26 September 2026

Older versions of the template tracked a placeholder `wrangler.json`. The first merge after this change deletes it on the template's side, so git stops once with a *modify/delete* conflict. Keep your file:

```bash
git merge upstream/main
git add wrangler.json
git commit
```

From then on it never conflicts again.

## The two remotes

Your fork is `origin`. The template is `upstream`, and you add it once:

```bash
git remote add upstream https://github.com/<owner>/<template-repo>.git
git fetch upstream
```

From then on, an update is `git fetch upstream` followed by `git merge upstream/main`.

## What each file does during an update

| File | What happens | Is that right? |
|---|---|---|
| `wrangler.json` | untouched: the template does not ship it | yes |
| `public/_headers` | deleted | yes: the CSP is generated at build time from `wrangler.json`. If you restore it, Vite copies it over the generated one and pins stale URLs in production |
| `config/*.config.js` | back to the neutral seed | yes: at runtime the truth lives in R2, not in these files |
| `custom/` | untouched — the template never ships it | yes. Slot changes are listed under "When an update changes behaviour" below |

After the merge, **do not run `npm run migrate`**. It would push the empty seed over your
real content.


## Verify the production update

Before pushing the updated `main` branch, run the production checks:

```bash
npm test
npm run build
head -2 dist/_headers
```

The CSP line must contain your real production R2 URL. If it contains `pub-xxxxxxxx`, stop:
your `wrangler.json` still uses a placeholder. Once the check passes, push the
production branch:

```bash
git push origin main
```

[Optional: test the deployment on staging](staging.md).

## When an update changes behaviour

### A link can belong to one area of the site

With areas in `custom/dashboard.jsx`, the dashboard asks where each link shows and saves it as `area` on the link. `src/api/index.js` also exports `linksFor(links, area)`, for your footers to show only theirs (see `docs/dashboard-extensions.md`). Links saved before show everywhere, and nothing changes for a fork without areas.

### The lightbox photo fades in whole

The lightbox keeps the photo hidden (`data-loading` on `.lightbox__img`) until it is loaded and decoded, then fades it in over 0.3 s, or at once with reduced motion. A photo already in the cache shows at once. A custom lightbox slot is not affected.

### Name and bio from the dashboard on your own single pages

The build now writes `dist/page-heads.json`, and the Worker can fill the title and descriptions of a single page with the name and bio saved from the dashboard (see `docs/pages.md`). Nothing changes until you list the page in `assets.run_worker_first` of your `wrangler.json`: without it Cloudflare serves the page as built, as before. Album requests read `page-heads.json` once before the album page: one more asset read, no more Worker requests.

### Pages for a collection of your own

A collection of `custom/worker.js` can declare its public pages with `pageFile`, `pagePaths` and `pages(doc)` (see `docs/dashboard-extensions.md`): the Worker gives each its title, description and photo and adds it to the sitemap. `src/api/index.js` also exports `fetchCollection`, `collectionPhotoUrl` and `isPreview`. A page of `custom/pages.config.js` can set `renderBlocking: true` (see `docs/pages.md`). Nothing changes for a fork that uses none of them.

### Share images for your own single pages

A single page in `custom/pages.config.js` can now declare `image` (see `docs/pages.md`). Nothing changes for pages without it. A page that declares it gets that `og:image` in the build instead of the one in its HTML.

### Existing staging users: preserve it before planning

Staging is now opt-in. If your current Terraform state already contains a staging
bucket, managed domain, or Access application, add this to `infra/terraform.tfvars`
before running the first `terraform plan` after the update:

```hcl
enable_staging = true
```

Without it, the default is `false` and Terraform proposes destroying those three
staging resources. Stop if the plan contains those destroys.

Some updates move more than code. Before merging, skim what is coming:

```bash
git log --oneline main..upstream/main
```

Two kinds of change deserve a second look, because tests pass either way:

- **A route was renamed.** Existing shared links keep working through redirects, but any
  hard-coded URL of your own — in a CV, a business card, an email signature — is yours to
  check.
- **An integration was replaced.** If a feature moved from a third-party service to the
  Worker, it may now need configuration that did not exist before. Secrets are the usual
  case.
  See the [runbook](runbook-cloudflare.md#9-contact-form-notifications-and-spam-protection),
  which spells out which values must be set together and what breaks when only one is.

### Slots and `custom/`

An update that renames a slot, changes a contract method, changes a field of a slot's `ctx`, or removes, renames or changes what an export of `src/api/index.js` takes or returns is listed here. After merging, run `npm test` and `npm run build`. `npm test` catches a renamed slot or contract method in your `custom/slots.js`, but not a changed `ctx` field — check your components against `docs/slots.md`. A removed or renamed export of `src/api/index.js` fails `npm run build`; `npm test` catches it only where a test of yours calls it.

The current slot contracts, handle ownership, page events, custom CSS ordering and explicit override errors are documented in [the extension guide](slots.md). `custom.example/` is the runnable reference; copy it to `custom/` in a disposable checkout before trying it.

### Your own content in the dashboard (2026-12-25)

- Opt-in: `custom/worker.js` and `custom/dashboard.jsx` add your own content, with its photos, to the dashboard, the draft and **Publish** (see [dashboard extensions](dashboard-extensions.md)). Without them nothing changes.
- The Worker's code moved from `src/worker.js` to `src/worker/create-worker.js`; `src/worker.js` is still the default entry point. If your fork edited `src/worker.js`, carry your changes over to the new file.
- If your `config/texts.config.js` is your own copy, add `admin.common.areasLabel`, `admin.publish.problemDocument` and `admin.publish.changeCollection` from the template's file.

### Canonical URLs and sitemap (2026-11-28)

Opt-in, nothing changes until you set it: `PUBLIC_SITE_ORIGIN`, the public HTTPS origin of your site (for example `https://www.example.com`, no path).

- **At build time** (an environment variable of the build, in Workers Builds or your shell), the pages get `<link rel="canonical">` and `og:url`, and the build writes `sitemap-paths.json` with home, about, your custom pages and every entry of your collections.
- **In the Worker** (`vars.PUBLIC_SITE_ORIGIN` in `wrangler.json`), album pages get their canonical URL on that origin and `/sitemap.xml` lists the build pages plus the albums. Without it `/sitemap.xml` answers 503: a sitemap needs absolute URLs on the public domain.

An album whose slug is taken by a template route or by the first segment of a custom page is left out of the sitemap.

A page that `public/_redirects` sends elsewhere is left out too (2026-12-06): for example `/ /photos 302` removes `/` from the sitemap. Rewrites (status 200) and rules with `*` or `:placeholder` stay as they are.

### Hearts on the album grid, and the lightbox caption (2026-12-06)

- With `siteConfig.hearts` on, every photo of the album grid has a heart too, always visible. The `photoGrid` slot context gains `hearts` (see [slots](slots.md#photogrid)); a custom grid that ignores it keeps working, without hearts.
- The hearts client gains `subscribe(listener)`: the grid follows hearts given in the lightbox.
- The lightbox caption shows only the position, for example `6/17`, no longer the file name. The image `alt` still carries it.
- New token `--color-on-overlay` in `theme/tokens.css`: the color of what sits on `--color-overlay-button`.

### Album categories and featured albums (2026-11-29)

- `albums.json` can hold `categories` (`[{ slug, title, marker }]`, at most 8) and, per album, `category` (a category slug or `null`) and `featured` (at most 5 albums). All three are optional: an `albums.json` without them stays valid, and one without categories is published in its old shape.
- The dashboard manages them only with `categories: true` in `config/admin.config.js` (a new Categories screen; category and "featured" in each album). Off by default.
- The template's pages do not show categories or featured albums. Custom pages read them with `fetchAlbumCollection()` and the new `category` and `featured` fields of `albumsToCards` (`docs/slots.md`).
- If your `config/texts.config.js` is your own copy, add the new `admin.categories` section and the new `admin.album`, `admin.albums`, `admin.publish` and `admin.common` keys from the template's file.

### Contact form errors in place (2026-11-29)

- The form checks the fields with the Worker's own rules (`contactFieldErrors` in `src/shared/contact-rules.js`) before sending, and shows each problem under its field, with a red border, instead of the browser's bubbles. An email such as `name@gmail` is refused there, not after a round trip.
- With Turnstile, nothing is sent without a token, and a refused, failed or expired check has its own message.
- New keys in `texts.about.form`: `challengeErrorMessage`, `challengeExpiredMessage` and `fieldErrors` (`required`, `tooLong`, `invalidEmail`). If your `config/texts.config.js` is your own copy, add them; until then the form falls back to `errorMessage`.

### Contact form protection (2026-11-28)

- The contact route needs a **rate limiter**: add the binding to `wrangler.json`, in production and, with staging, in `env.staging` with a different `namespace_id` (bindings are not inherited by Wrangler environments). `npm run infra:sync` writes both from `wrangler.example.json`.

  ```jsonc
  "ratelimits": [
    { "name": "CONTACT_RATE_LIMITER", "namespace_id": "1001", "simple": { "limit": 5, "period": 60 } }
  ]
  ```

  Without it the form answers `503 PROTECTION_UNAVAILABLE` on purpose: a form that refuses is noticed at once, one that accepts everything is not.
- `TURNSTILE_NOT_CONFIGURED` is now `PROTECTION_UNAVAILABLE`. With a secret, the Worker also checks that the token was issued for your hostname and the `contact` action; the widget sends that action.
- Turnstile stays optional. To make it mandatory, set `"TURNSTILE_REQUIRED": "true"` in `vars`: without both sitekey and secret the form then refuses every submission.
- The form reads at most 16 KB of body, only as `application/json`, and the contact email rule refuses quotes and angle brackets.
- `npm run security:check -- wrangler.json [production|staging]` checks the private bucket, the rate limiter and, where required, the sitekey before a deploy: use it in your build command.

### Links and editable page texts (2026-09-27)

- **Changed `ctx` field:** `site.social` (an object of network → URL) is now `site.links`, an ordered array of `{ url, label? }`. A component of yours that reads `site.social` must read `site.links`; `linkLabel(link, texts)` in the public API gives the text to show.
- `config/site.config.js`: the seed field `social` becomes `links`. An old `social` object, in the seed or in the `site.json` already on R2, is still read and turned into links.
- The landing's `ctx.data` now also carries `texts`, the UI copy with the texts edited from the dashboard applied; nav and footer receive those texts too.

### F3 (2026-09-26): routes and reserved slugs

- `/contatti` no longer redirects to `/about`. Old links to `/contatti` now reach the album page and answer "album not found", unless you have an album with that slug.
- The dashboard refuses new albums named `album` or `index`, as it already did for `about`, `admin`, `api` and `assets`. Albums that already have one of these slugs are not touched: they stay in the list and in the dashboard, and on the public site the template page answers at that address.
- The Worker no longer refuses reserved slugs when albums are saved or photos are uploaded. The dashboard is where new names are checked.

### Before sharing (2026-09-26): Node and Turnstile

- Node.js 22.12 or later is required; `package.json` now declares it in `engines`.
- With `TURNSTILE_SITEKEY` set and no `TURNSTILE_SECRET`, the contact form now answers `503 TURNSTILE_NOT_CONFIGURED` instead of accepting unverified messages. Set the secret with `npx wrangler versions secret put TURNSTILE_SECRET`, or remove the sitekey.

### Private message bucket (2026-09-26)

Contact messages (and, later, the dashboard draft) now go to a private bucket, `<project_name>-private`, with no public URL. (Before release it was called `<project_name>-messages`, with the binding `MESSAGES_BUCKET`: if you created that bucket from a pre-release branch, empty it, delete it, and apply again.) Before updating, read the messages you want to keep in the dashboard: after the update the dashboard reads only the new bucket, and the old ones stay in the photo bucket under `_messages/`, where you can delete them from the R2 dashboard. Then:

1. With Terraform: `terraform -chdir=infra plan` must show only the new bucket (two with staging), then apply, `terraform -chdir=infra output -json > infra/outputs.json` and `npm run infra:sync`. By hand: create the bucket without public access and add `{ "binding": "PRIVATE_BUCKET", "bucket_name": "<project_name>-private" }` to `r2_buckets` in `wrangler.json`.
2. Commit `wrangler.json` and deploy. Without the binding, the contact form answers `500 STORAGE_UNAVAILABLE` on purpose instead of writing to the public bucket.

### Domain attached by the deploy (2026-09-26)

After `terraform -chdir=infra apply` (no resource changes, one new output), `terraform -chdir=infra output -json > infra/outputs.json` and `npm run infra:sync`, `wrangler.json` gains `routes` with your domain as a custom domain and, without staging, `"workers_dev": false` and `"preview_urls": false`. If you already attached the domain by hand, the deploy keeps it. Your site then stops answering on its `workers.dev` address.

## If it goes wrong

Nothing here is destructive as long as you have not pushed. A fast-forward only moved a
label, so put it back:

```bash
git reset --hard origin/main    # before pushing: undoes the merge entirely
```

Your saved `~/wrangler.mysite.json` is still there. Start again.

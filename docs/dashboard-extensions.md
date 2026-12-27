# Adding your own content to the dashboard

A fork can manage content of its own — recipes, projects, events — in the same dashboard as the albums, with the same draft and the same **Publish**. All the code stays in `custom/`: no template file is edited. Without the two files below nothing changes.

| You write | What it does |
|---|---|
| `custom/worker.js` | tells the Worker about your **collections**: JSON documents with their photos |
| `custom/dashboard.jsx` | adds **areas** to the dashboard: a switch at the top, with your own sections and screens |

## A collection

One JSON document, with the photos it names. The object has no dependencies: the Worker and your screens can share it.

```js
// custom/recipes/collection.js
const isPhoto = name => typeof name === 'string' && /^[a-z0-9][a-z0-9._-]*\.webp$/.test(name);

export const recipes = {
  name: 'recipes',
  empty: { items: [] },
  validate(doc) {
    if (!Array.isArray(doc?.items)) return { ok: false, error: 'items: not an array' };
    for (const { slug, title, photo } of doc.items) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(slug) || typeof title !== 'string')
        return { ok: false, error: 'item: invalid slug or title' };
      if (photo !== null && !isPhoto(photo)) return { ok: false, error: `${slug}: invalid photo` };
    }
    return { ok: true };
  },
  photos: doc => doc.items.filter(item => item.photo).map(({ slug, photo }) => ({ slug, name: photo })),
  diff(before, after) {
    const old = new Set(before.items.map(item => item.slug));
    return after.items
      .filter(item => !old.has(item.slug))
      .map(({ slug, title }) => ({ type: 'recipe-added', slug, title }));
  },
};
```

| Field | Contract |
|---|---|
| `name` | lowercase letters, digits and dashes. It is part of addresses and file names: do not change it later |
| `empty` | the document before anything is saved; `validate` must accept it |
| `validate(doc)` | `{ ok: true }` or `{ ok: false, error }`. It receives any JSON: never throw. The Worker saves only what it accepts |
| `photos(doc)` | every photo the document names, `[{ slug, name }]`: `slug` is the item, `name` a `.webp` file. **A published photo missing from this list is deleted at the next publication** |
| `diff(before, after)` | what changed, `[{ type, slug?, title? }]`, for the dashboard's list of changes. A difference you do not list is shown as a generic change |

`photos` and `diff` only receive documents that `validate` accepts. When you make the rules stricter, a document saved before may be refused: publishing then stops and shows the `error`, and the site does not change.

### Pages of a collection

Optional. When every item has a page of its own, the Worker can give each address its title, description and photo, as it does for the albums, without a deploy. The three fields go together:

| Field | Contract |
|---|---|
| `pageFile` | the built page to serve, `'/recipes.html'`: a single page of `custom/pages.config.js` |
| `pagePaths` | the addresses it answers, `['/recipes', '/recipes/:slug']` |
| `pages(doc)` | the pages of a document, `[{ path, title, description, photo }]`. `photo` is `{ slug, name }`, one of `photos(doc)`, or `null` |

```js
pageFile: '/recipes.html',
pagePaths: ['/recipes', '/recipes/:slug'],
pages: doc => [
  { path: '/recipes', title: 'Recipes', description: '', photo: null },
  ...doc.items.map(({ slug, title, photo }) => ({
    path: `/recipes/${slug}`,
    title,
    description: '',
    photo: photo && { slug, name: photo },
  })),
],
```

- The title gets the site's name after it. An empty description becomes the bio. Without a photo the page keeps its `image`.
- An address that is not in `pages(doc)` answers 404, with the same page: your script says what is missing. If the document cannot be read, the page is served as built, with status 200.
- The pages are added to `/sitemap.xml`.
- Add the first address to `assets.run_worker_first` in `wrangler.json`, as for the [single pages](pages.md): Cloudflare finds a built file there and would not ask the Worker. The addresses with `:slug` need nothing.

## The Worker

```js
// custom/worker.js
import { createWorker } from '../src/worker/create-worker.js';
import { recipes } from './recipes/collection.js';

export default createWorker({ collections: [recipes] });
```

In `wrangler.json`, make it the entry point: `"main": "custom/worker.js"`.

Your pages read the published document at `GET /api/data/collections/recipes` (404 until the first publication). Its photos are at `<r2PublicUrl>/_collections/recipes/<slug>/<name>`. From a page of `custom/`, `fetchCollection('recipes', recipes.validate)` and `collectionPhotoUrl(r2PublicUrl, 'recipes', slug, name)` of `/src/api/index.js` do it for you, and in the dashboard's preview they read the draft. **Everything in a published document can be read by anyone**, also what your pages do not show.

## The dashboard

```jsx
// custom/dashboard.jsx
import { RecipesScreen } from './recipes/RecipesScreen.jsx';

export default {
  mainLabel: 'Photography',
  areas: [
    {
      id: 'recipes',
      label: 'Recipes',
      collection: 'recipes',
      sections: [{ path: '/recipes', label: 'Recipes', icon: 'M4 6h16M4 12h16M4 18h16' }],
      routes: [{ path: 'recipes', element: <RecipesScreen /> }],
      describeChange: ({ type, title }) => (type === 'recipe-added' ? `New recipe: ${title}` : null),
    },
  ],
};
```

| Field | Contract |
|---|---|
| `mainLabel` | the name of the albums' part in the switch |
| `id` | first segment of all the area's addresses. Not `album`, `categories`, `site`, `messages`, `hearts`, `main` |
| `sections` | the entries of the menu, in place of Albums and Categories. `icon` is the `d` of an SVG path in a 24×24 box, drawn as a line. The first is where the switch leads |
| `routes` | [React Router](https://reactrouter.com) routes, `{ path, element }`; `path` may have parameters |
| `collection` | optional: the collection whose changes and problems this area names |
| `describeChange(change)`, `describeProblem(problem)` | optional: one line of text, or nothing to use the generic one |
| `sitePanel` | optional: an element shown at the end of the Site screen |
| `previewPath` | optional: the page "Preview" opens, with `?preview=1`; the Site screen shows it while a link of this area is edited. Without it the button is hidden in this area |

Site, Messages and Hearts are shared by every area.

### Links of an area

With at least one area, the dashboard asks where each of the site's links shows: in the albums' part, in one area, or everywhere. The choice is saved as `area` on the link (`'main'` for the albums' part, otherwise the area's `id`); a link without it shows everywhere. Your pages choose what to show with `linksFor` of `/src/api/index.js`:

```js
import { linksFor } from '/src/api/index.js';

const links = linksFor(site.links, 'recipes'); // the links of this area and the ones shown everywhere
```

The template's own footer shows them all.

## Your screens

Import from the dashboard only through `/src/dashboard/extension.js`:

```jsx
// custom/recipes/RecipesScreen.jsx
import { Button, collectionPhotoSrc, useCollection } from '/src/dashboard/extension.js';

export function RecipesScreen() {
  const { doc, setDoc, isError } = useCollection('recipes');
  if (isError) return <p role="alert">The recipes could not be read.</p>;
  if (!doc) return null;
  const add = () =>
    setDoc(prev => ({
      items: [...prev.items, { slug: `recipe-${Date.now()}`, title: 'New recipe', photo: null }],
    }));
  return (
    <section>
      <h1 className="dash-screen-title">Recipes</h1>
      <Button variant="primary" onClick={add}>
        New recipe
      </Button>
      <ul>
        {doc.items.map(({ slug, title, photo }) => (
          <li key={slug}>
            {photo && <img src={collectionPhotoSrc('recipes', slug, photo)} alt="" width="80" />}
            {title}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

| Export | What it does |
|---|---|
| `useCollection(name)` | `{ doc, setDoc, isPending, isError }`. `setDoc(next, { now })` takes a document or a function of the latest one, shows it at once and saves it shortly after (`now: true`: without waiting). It returns `false`, and does nothing, until the document has loaded |
| `useCollectionUpload(name)` | `{ uploading, upload }`. `upload({ slug, files, onUploaded })` compresses and uploads photos one after the other, also if the screen closes. `onUploaded({ name, width, height })` is where you put the photo in the document; return `false` if its item is gone and the photo is removed. It resolves to `{ errors }`, one line for each file left out |
| `collectionPhotoSrc(name, slug, photo)` | where the dashboard shows a photo, published or not |
| `removeStagedPhoto(name, slug, photo)` | drops a photo not published yet; call it when you take a photo out of the document |
| `useIsPublishing()` | `true` while a publication runs: disable uploads and deletions |
| `Button`, `Sheet`, `ConfirmDialog`, `Icon`, `MoveButtons`, `useSortable`, `moveItem` | the dashboard's own controls, described in their files |

The dashboard's shared classes (`dash-screen-head`, `dash-screen-title`, `dash-label`, `dash-input`, `dash-hint`, `dash-empty`, `dash-form__error`) and its `--admin-*` colours can be used in your screens. Name your own classes with another prefix.

Do not import `src/api/index.js` from the dashboard's screens: it belongs to the public pages.

## Stability

The two contracts above and the exports of `src/dashboard/extension.js` are public: a change that breaks them is announced in `docs/upgrading.md`.

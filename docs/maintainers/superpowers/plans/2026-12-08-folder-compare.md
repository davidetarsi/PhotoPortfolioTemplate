# Compare an album with a folder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In an open album of the dashboard, "Compare with a folder" lists the photos to upload, to remove and to replace against a folder the owner keeps (e.g. a Lightroom publish folder), and acts on them through the draft.

**Architecture:** Every upload records `source` (the normalized local file name) in the manifest. A pure function compares the picked folder's files with the manifest. A component in the album screen shows the three lists and calls the existing upload (extended with in-place replacement) and the existing delete confirmation.

**Tech Stack:** React 19, TanStack Query, Vitest + Testing Library (jsdom), plain CSS.

**Spec:** `docs/maintainers/superpowers/specs/2026-12-08-folder-compare-design.md`

## Global Constraints

- Everything goes to the draft; the site changes only on "Publish".
- Match key: `entry.source ?? entry.name` for the album, `normalizeFilename(file.name)` for the folder.
- Folder files: extensions `.jpg`, `.jpeg`, `.png`, `.webp` (case-insensitive), only the folder's own files, names starting with `.` skipped.
- "To replace" when `file.lastModified > entry.uploadedAt`; never without `uploadedAt`.
- A replacement gets a new unique name, keeps `source`, takes the old place; cover and hero follow; the old waiting copy is deleted.
- No photo removed without its own confirmation; an empty folder proposes no removal.
- Every text in `config/texts.config.js` and `config/texts.it.js` (`texts.parity.test.js` enforces it).
- Disabled while an upload or a publish runs, or when the manifest failed to load.

## Review Focus

1. A folder of an album uploaded before the naming template: every photo "to remove" — the warning must show and nothing may be removed in one click.
2. Two manifest entries with the same key (a legacy `dsc.webp` and a `dsc-2.webp` carrying `source: 'dsc.webp'`): reported as a conflict, never replaced or removed by the comparison.
3. Replacing the cover or the hero photo: cover and hero must point to the new name after the upload, including its size for the cover.
4. A replacement whose upload fails: the old photo stays, untouched, in its place.
5. Acting on a stale list: after each upload, replacement or removal the lists are recomputed from the current manifest, not from the moment the folder was picked.

---

### Task 1: `source` in the manifest

**Files:**
- Modify: `src/shared/content-rules.js` (`validateManifestShape`)
- Modify: `src/dashboard/lib/upload-manager.js` (`runBatch`)
- Test: `src/shared/content-rules.test.js`, `src/dashboard/lib/upload-manager.test.js`

**Interfaces:**
- Produces: manifest entries `{ name, width, height, capturedAt?, uploadedAt, source }` from every new upload; `source = normalizeFilename(file.name)`.

- [ ] **Step 1: Failing tests**
  - `validateManifestShape accepts an optional source that follows the photo name rule`: `[{ name: 'a.webp', width: 1, height: 1, source: 'a.webp' }]` → ok; `source: '../x'` → `{ ok: false }` with error containing `invalid source`; `source: 3` → not ok.
  - `runBatch records the local name before the counter as source`: existing manifest `[{ name: 'dsc.webp' }]`, file `DSC.jpg` → uploaded entry `{ name: 'dsc-2.webp', source: 'dsc.webp' }`.
- [ ] **Step 2:** `npx vitest run src/shared/content-rules.test.js src/dashboard/lib/upload-manager.test.js` — Expected: the new tests FAIL.
- [ ] **Step 3:** Validator: `if (e.source !== undefined && !isPhotoName(e.source)) return fail(\`manifest: invalid source for "${e.name}"\`)`. `runBatch`: keep `source` on each job and put it in the entry.
- [ ] **Step 4:** Same command — Expected: PASS; then `npm test` green.
- [ ] **Step 5:** Commit `feat(dashboard): ogni foto caricata ricorda il nome del file da cui viene`.

### Task 2: the comparison

**Files:**
- Create: `src/dashboard/lib/folder-compare.js`
- Test: `src/dashboard/lib/folder-compare.test.js`

**Interfaces:**
- Consumes: `normalizeFilename` from `./naming.js`.
- Produces:
  ```js
  /** @returns {{ toUpload: File[], toRemove: object[], toReplace: {file: File, entry: object}[],
   *   conflicts: {key: string, files: string[], photos: string[]}[], noMatch: boolean, emptyFolder: boolean }} */
  export function compareFolder(files, manifest)
  ```
  `files` are `File`s from `<input webkitdirectory>` (`webkitRelativePath` like `album/x.jpg`). Lists keep folder order (`toUpload`) and manifest order (`toRemove`, `toReplace`).

- [ ] **Step 1: Failing tests** (fake files: `{ name, webkitRelativePath, lastModified }`)
  - `lists the folder images missing from the album as to upload`: folder `a.jpg`, `b.jpg`; manifest `[a.webp]` → `toUpload` = `[b.jpg]`.
  - `ignores subfolders, hidden files and other formats`: `album/sub/c.jpg`, `album/.DS_Store`, `album/._a.jpg`, `album/notes.txt`, `album/raw.NEF` → all ignored; `album/D.JPG` kept.
  - `lists album photos without a file as to remove`: manifest `[a.webp, z.webp]`, folder `a.jpg` → `toRemove` = `[z.webp entry]`, `noMatch` false.
  - `matches by source before name`: entry `{ name: 'dsc-2.webp', source: 'dsc.webp' }`, folder `DSC.jpg` → nothing to upload or remove.
  - `marks files newer than their upload as to replace`: entry `uploadedAt: 100`, file `lastModified: 101` → in `toReplace`; `lastModified: 100` → not; entry without `uploadedAt` → never.
  - `reports two folder files with the same key as a conflict and uploads neither`: `DSC_1.jpg`, `dsc_1.png` → `conflicts[0].files` both names; not in `toUpload`.
  - `reports two album photos with the same key as a conflict, never removing or replacing them` (Review Focus 2).
  - `says when no photo of the album matches the folder`: manifest `[a.webp]`, folder `x.jpg` → `noMatch` true.
  - `proposes no removal for a folder without images`: folder only `.DS_Store` → `emptyFolder` true, `toRemove` `[]`.
- [ ] **Step 2:** `npx vitest run src/dashboard/lib/folder-compare.test.js` — Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. Own files: `webkitRelativePath.split('/').length <= 2` (an empty path counts as own). `noMatch` = manifest not empty, folder has images, and no entry matched.
- [ ] **Step 4:** Same command — Expected: PASS.
- [ ] **Step 5:** Commit `feat(dashboard): confronto tra un album e una cartella`.

### Task 3: replacing in place

**Files:**
- Modify: `src/dashboard/lib/upload-manager.js`, `src/dashboard/features/album/upload-context.jsx`
- Test: `src/dashboard/lib/upload-manager.test.js`, `src/dashboard/features/album/upload-context.test.jsx`

**Interfaces:**
- Consumes: Task 1 entries.
- Produces:
  - `runBatch({ ..., replaces?: Map<File, string> })` → result gains `replaced: { from: string, to: string }[]` (successful uploads only); `putManifest(manifest, replaced)`.
  - `start({ slug, files, setManifest, makeProcessFileImpl?, replaces?, onReplaced? })`; `onReplaced(replaced)` is called once after a batch whose `replaced` is not empty.

- [ ] **Step 1: Failing tests**
  - `runBatch puts a replacement in the place of the photo it replaces`: manifest `[a, b, c]` (names `.webp`), file `b.jpg` replacing `'b.webp'` → manifest names `['a.webp', 'b-2.webp', 'c.webp']`, `replaced` `[{ from: 'b.webp', to: 'b-2.webp' }]`, new entry `source: 'b.webp'`.
  - `runBatch keeps the old photo when its replacement fails` (Review Focus 4): `uploadPhoto` rejects → manifest unchanged, `replaced` `[]`.
  - `start swaps the draft entry and reports the replacement` (upload-context, with `fakeWorker` as in `UploadPanel.test.jsx`): after the batch the draft manifest has the new name at the old index and `onReplaced` was called with the pair.
- [ ] **Step 2:** `npx vitest run src/dashboard/lib/upload-manager.test.js src/dashboard/features/album/upload-context.test.jsx` — Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. In `upload-context`, the `add` given to `setManifest` replaces `from` with the new entry at its index when `from` is still in `prev`, and appends otherwise.
- [ ] **Step 4:** Same command — Expected: PASS; `npm test` green.
- [ ] **Step 5:** Commit `feat(dashboard): una foto si può sostituire mantenendo il suo posto`.

### Task 4: "Compare with a folder" in the album

**Files:**
- Create: `src/dashboard/features/album/FolderCompare.jsx`, `src/dashboard/features/album/FolderCompare.test.jsx`
- Modify: `src/dashboard/features/album/AlbumScreen.jsx`, `src/dashboard/features/album/album.css`, `config/texts.config.js`, `config/texts.it.js`

**Interfaces:**
- Consumes: `compareFolder` (Task 2), `useUpload(slug).start` with `replaces`/`onReplaced` (Task 3).
- Produces: `<FolderCompare slug photos setManifest disabled onRemove onReplaced makeProcessFileImpl? />`. `onRemove(name)` opens the existing photo delete confirmation (`setDeletingPhoto`); `onReplaced(pairs)` in `AlbumScreen` moves `coverName`/`coverWidth`/`coverHeight` and `site.hero.name` to the new name and sends `DELETE /api/admin/staging/<slug>/<old>`, as `deletePhoto` does.
- Texts under `texts.admin.album.compare` (EN / IT): `button` "Compare with a folder" / "Confronta con una cartella"; `toUpload` "To upload ({n})" / "Da caricare ({n})"; `toRemove` "No longer in the folder ({n})" / "Non più nella cartella ({n})"; `toReplace` "Edited after the upload ({n})" / "Modificate dopo il caricamento ({n})"; `conflicts` "Same name twice" / "Stesso nome due volte"; `uploadAll` "Upload all" / "Carica tutte"; `replaceAll` "Replace all" / "Sostituisci tutte"; `remove` "Remove" / "Togli"; `match` "The album and the folder match." / "L'album e la cartella coincidono."; `empty` "No photos in this folder: check it is the right one." / "Nessuna foto in questa cartella: controlla che sia quella giusta."; `noMatch` "No photo of the album is in this folder: the names may follow another rule. Check before removing anything." / "Nessuna foto dell'album è in questa cartella: forse i nomi seguono un'altra regola. Controlla prima di togliere qualcosa."; `close` "Close" / "Chiudi".

- [ ] **Step 1: Failing tests** (`FolderCompare.test.jsx`, render inside `UploadProvider` as `UploadPanel.test.jsx`)
  - `picking a folder shows the three lists with their counts`.
  - `"Upload all" uploads only the files to upload` (worker receives one `PUT /api/admin/staging/...` per file).
  - `"Remove" asks onRemove for that photo and removes nothing itself`.
  - `the lists follow the album`: rerender with the photo removed from `photos` → it leaves "No longer in the folder" (Review Focus 5).
  - `with no match the warning shows and no remove-all exists` (Review Focus 1).
  - `the button is disabled while disabled is true`.
  - In `AlbumScreen.test.jsx`: `replacing the cover moves the cover to the new photo` and `replacing the hero moves the hero` (Review Focus 3).
- [ ] **Step 2:** `npx vitest run src/dashboard/features/album` — Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. The component keeps only the picked `File[]` in state and computes `compareFolder(files, photos)` on render; the input is `<input type="file" webkitdirectory multiple className="visually-hidden">` opened by the button in `dash-screen-head__actions`; the result is a `role="region"` with `aria-labelledby` and the three lists, empty ones hidden. Upload calls `start({ files: toUpload })`, replace calls `start({ files, replaces: new Map(toReplace.map(r => [r.file, r.entry.name])), onReplaced })`.
- [ ] **Step 4:** `npx vitest run src/dashboard config` — Expected: PASS (parity included); then `npm run lint` and `npm test` green.
- [ ] **Step 5:** Commit `feat(dashboard): confronta un album con una cartella`.

### Task 5: guide for the owner

**Files:**
- Create: `docs/folder-compare.md`
- Modify: `README.md` (one line in the dashboard section linking the guide)

- [ ] **Step 1:** Write the guide: why a folder per album; Lightroom Classic example (publish service "Hard Drive", one published collection per album, file naming "Date (YYYY-MM-DD) + `_` + Filename", publish, then "Compare with a folder"); what the three lists mean; other tools in one line (any tool that keeps a folder per album).
- [ ] **Step 2:** `npm run lint` (markdown included if configured) — Expected: no new errors.
- [ ] **Step 3:** Commit `docs: guida al confronto con una cartella`.

After the template PR is merged, the site takes it with the usual merge of `upstream/main` on a branch towards `staging`.

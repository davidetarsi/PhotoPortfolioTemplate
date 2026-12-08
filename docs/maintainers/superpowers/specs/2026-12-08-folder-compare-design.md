# Dashboard: compare an album with a folder

Design of 08/12/2026, approved by Davide in conversation ("così mi va bene, scrivi pure il
design e poi il piano").

## Why

The site keeps only reduced copies (1900 px WebP): the real photos live on the owner's
disk. Davide works in Lightroom Classic, RAW files on an external SSD. He wants to know,
for every photo on the site, which file it comes from, and to keep the site in step with
his choices without a hand-copied "site" folder that drifts.

The chosen flow: in Lightroom, one published collection per site album (publish service
"Hard Drive"). Lightroom keeps a folder per album up to date: it exports new photos,
re-exports edited ones, deletes removed ones. The dashboard compares that folder with the
album and says what to do.

## Goals

- In an open album, **"Compare with a folder"**: the owner picks a folder; the dashboard
  lists, without changing anything yet:
  - **To upload:** images in the folder that are not in the album. One button uploads them
    all, through the usual upload.
  - **To remove:** photos in the album whose file is no longer in the folder. Each one is
    removed with its own confirmation, as the bin on the photo does today.
  - **To replace:** files newer than the upload of their photo (Lightroom re-exported them
    after an edit). One button replaces them.
- Everything goes to the draft, as today: the site changes only on "Publish".
- Works in Safari on a Mac, with nothing to install.

## Non-goals

- No automatic sync and no command line: uploads stay in the dashboard, behind Access. A
  key on the owner's computer would be one more thing to protect.
- No storage of local paths: the browser does not give them, and the folder of an album
  is known to the owner.
- No comparison of image contents (hashes): the name and the file date are enough with a
  publish service that owns the folder.

## Anti-goals

- A comparison that proposes removing photos the owner did not remove. Photos uploaded
  before the folder existed must not all show up as "to remove" without saying why.
- Replacing a photo under the same name: browsers and the CDN in front of the bucket keep
  the old image under that address.

## How it matches

- **Key.** Every upload records `source`: the normalized name of the local file
  (`normalizeFilename(file.name)`) before the counter that makes names unique. A manifest
  entry is matched by `source ?? name`; a folder file by `normalizeFilename(file.name)`.
  Older entries without `source` match by their name, which is the same thing for every
  photo that never got a counter.
- **Folder files.** Only images the upload accepts (`.jpg`, `.jpeg`, `.png`, `.webp`),
  only the folder's own files (not subfolders), hidden files skipped (`.DS_Store`).
- **Two folder files with the same key** (e.g. `DSC_1.jpg` and `dsc_1.png`): listed apart
  as a conflict, not uploaded; the owner renames them in Lightroom.
- **Two album photos with the same key** (a legacy `dsc.webp` and a replacement): listed
  as a conflict, never removed or replaced by the comparison.
- **Edited.** `file.lastModified > entry.uploadedAt` (both in ms). An entry without
  `uploadedAt` is never "to replace".
- **Replacing.** The new file is uploaded under a new unique name (the usual counter), with
  the same `source`. It takes the old entry's place in the order; the cover and the hero
  move to it when they were the old photo; the old entry leaves the manifest and its
  waiting copy is deleted, as the bin does.
- **Nothing to do.** The comparison says the album and the folder match.
- **No photo of the album matches.** "To remove" then holds the whole album: the list says
  that the names probably follow another rule (photos uploaded before the naming template)
  and that nothing should be removed before checking.
- **Empty folder or no images.** The comparison says so and proposes nothing to remove:
  an empty folder is far more often the wrong folder than an empty album.

## Constraints

- Template first (`PhotoPortfolioTemplate`), then the site through the usual merge of
  `upstream/main`.
- `validateManifestShape` accepts an optional `source`, a string that passes the photo
  name rule.
- The folder picker is `<input type="file" webkitdirectory>`; Safari, Chrome and Firefox
  support it. Folder drop is not required.
- Texts in `config/texts.config.js`, in both languages, as every dashboard text.
- Disabled while an upload or a publish runs, and when the manifest failed to load, as the
  upload zone.

## Left to the builder

- Where the button sits in the album head and how the three lists look, in the style of
  the dashboard (`ConfirmDialog`, `Button`, the upload rows).
- Whether the result stays open after an action or is recomputed: it must never act on a
  stale list.

## Outside the code

A short guide for the owner: in Lightroom Classic, the "Hard Drive" publish service, one
published collection per album, a file naming template that makes names unique (date +
original name), and the folder to pick in the dashboard.

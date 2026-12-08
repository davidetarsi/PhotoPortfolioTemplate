# Keeping an album in step with a folder

The site keeps reduced copies of your photos (WebP, at most 1900 px). The real files stay on
your disk. **Compare with a folder**, in an open album of the dashboard, tells you what
differs between the album and a folder you keep for it, so you always know which file each
photo comes from.

## The idea: one folder per album, kept by your photo tool

Do not copy photos into a "site" folder by hand: it drifts. Let your photo tool keep one
folder per album up to date, and compare the album with that folder.

### Lightroom Classic

1. In the **Publish Services** panel, choose **Hard Drive → Set Up…**. Call it "Site" and
   pick a folder on your disk for it.
2. Under **File Naming**, choose a custom name that makes every file unique, for example
   `Date (YYYY-MM-DD)` + `_` + `Filename`: `2026-11-27_DSC_4821.jpg`. Camera numbers restart
   every 10,000 shots, so the original name alone can repeat. The date also lets you find the
   original in Lightroom from the name on the site.
3. Export as JPEG, sRGB. A long edge of about 3000 px is plenty: the dashboard reduces
   the photo to 1900 px.
4. Right-click the service → **Create Published Collection**, one per album of the site.
   Drag the photos in and press **Publish**. Lightroom exports new photos, re-exports the
   ones you edit after publishing, and deletes the ones you take out of the collection.
5. Check where the files land: each album needs a folder that holds only its photos.

Any other tool works the same way if it keeps one folder per album.

## In the dashboard

Open the album, press **Compare with a folder** and choose the album's folder. Nothing
changes until you act:

- **To upload**: files in the folder that are not in the album. **Upload all** uploads them
  as usual.
- **Edited after the upload**: files newer than their photo on the site (you edited them and
  published again). **Replace all** uploads the new version under a new name and puts it in
  the place of the old one; the cover and the home image follow. The new name avoids
  browsers showing the old version they remember.
- **No longer in the folder**: photos of the album without a file. Each one is removed with
  its own confirmation.
- **Same name twice**: two files (or two photos) that would have the same name on the site.
  Rename one in your tool, then compare again.

As with every change in the dashboard, the site changes only when you publish.

### When the comparison looks wrong

- **Every photo is "no longer in the folder"**: the names on the site follow another rule,
  usually because those photos were uploaded before you set the naming. Check before
  removing anything. **Upload all** stays off meanwhile, so the album is not doubled: once
  the old photos are removed one by one, the new ones can be uploaded.
- **"No photos in this folder"**: the folder holds no JPG, PNG or WebP of its own (photos in
  subfolders are not counted). It is probably not the right folder.
- **Photos uploaded before this feature** are recognised by their name on the site; a photo
  that was renamed with a counter (`-2`) on upload is not, and shows up in both lists.

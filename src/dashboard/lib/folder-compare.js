// Compares an album with a folder the owner keeps (e.g. a Lightroom publish folder): what
// to upload, what to remove, what was edited after its upload. Pure: the screen acts.
import { normalizeFilename } from './naming.js';

const IMAGE_RE = /\.(jpe?g|png|webp)$/i;

/**
 * True for a file the comparison looks at: an image the upload accepts, in the folder
 * itself (not a subfolder), not hidden.
 * @param {{name: string, webkitRelativePath?: string}} file - A picked file.
 * @returns {boolean} Whether the file counts.
 */
function isFolderImage(file) {
  const depth = (file.webkitRelativePath || file.name).split('/').length;
  return depth <= 2 && !file.name.startsWith('.') && IMAGE_RE.test(file.name);
}

/** The key an album photo is found by: the local file it came from, else its name. */
const photoKey = entry => entry.source ?? entry.name;

const groupBy = (items, key) => {
  const groups = new Map();
  for (const item of items) {
    const k = key(item);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return groups;
};

/**
 * Compares the files of a folder with an album's manifest.
 * A key shared by two files or two photos is a conflict: never uploaded, replaced or
 * removed, only reported. A folder without images proposes no removal.
 * @param {Array<File>} files - Files picked with `<input webkitdirectory>`.
 * @param {Array<object>} manifest - The album's photos.
 * @returns {{toUpload: File[], toRemove: object[], toReplace: {file: File, entry: object}[],
 *   conflicts: {key: string, files: string[], photos: string[]}[], noMatch: boolean,
 *   emptyFolder: boolean}} What differs.
 */
export function compareFolder(files, manifest) {
  const images = [...files].filter(isFolderImage);
  const byFile = groupBy(images, file => normalizeFilename(file.name));
  const byPhoto = groupBy(manifest, photoKey);
  const conflicts = [];
  for (const key of new Set([...byFile.keys(), ...byPhoto.keys()])) {
    const sameFiles = byFile.get(key) ?? [];
    const samePhotos = byPhoto.get(key) ?? [];
    if (sameFiles.length > 1 || samePhotos.length > 1)
      conflicts.push({ key, files: sameFiles.map(f => f.name), photos: samePhotos.map(p => p.name) });
  }
  const conflicted = new Set(conflicts.map(c => c.key));

  const toUpload = images.filter(file => {
    const key = normalizeFilename(file.name);
    return !conflicted.has(key) && !byPhoto.has(key);
  });
  const toReplace = [];
  const toRemove = [];
  for (const entry of manifest) {
    const key = photoKey(entry);
    if (conflicted.has(key)) continue;
    const [file] = byFile.get(key) ?? [];
    if (!file) {
      if (images.length) toRemove.push(entry);
    } else if (Number.isFinite(entry.uploadedAt) && file.lastModified > entry.uploadedAt) {
      toReplace.push({ file, entry });
    }
  }
  const noMatch = manifest.length > 0 && images.length > 0 && manifest.every(e => !byFile.has(photoKey(e)));
  return { toUpload, toRemove, toReplace, conflicts, noMatch, emptyFolder: images.length === 0 };
}

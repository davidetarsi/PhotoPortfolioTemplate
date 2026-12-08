import { describe, it, expect } from 'vitest';
import { compareFolder } from './folder-compare.js';

const file = (name, lastModified = 0, folder = 'album') => ({
  name: name.split('/').pop(),
  webkitRelativePath: `${folder}/${name}`,
  lastModified,
});
const photo = (name, more = {}) => ({ name, width: 4, height: 3, ...more });
const names = list => list.map(item => item.name);

describe('compareFolder', () => {
  it("elenca da caricare le immagini della cartella che mancano nell'album", () => {
    const result = compareFolder([file('a.jpg'), file('b.jpg')], [photo('a.webp')]);
    expect(names(result.toUpload)).toEqual(['b.jpg']);
    expect(result.toRemove).toEqual([]);
  });

  it('ignora sottocartelle, file nascosti e altri formati', () => {
    const files = [
      file('sub/c.jpg'),
      file('.DS_Store'),
      file('._a.jpg'),
      file('notes.txt'),
      file('raw.NEF'),
      file('D.JPG'),
    ];
    expect(names(compareFolder(files, []).toUpload)).toEqual(['D.JPG']);
  });

  it("elenca da togliere le foto dell'album senza un file", () => {
    const result = compareFolder([file('a.jpg')], [photo('a.webp'), photo('z.webp')]);
    expect(names(result.toRemove)).toEqual(['z.webp']);
    expect(result.noMatch).toBe(false);
  });

  it('confronta prima con source e poi con il nome', () => {
    const result = compareFolder([file('DSC.jpg')], [photo('dsc-2.webp', { source: 'dsc.webp' })]);
    expect(result.toUpload).toEqual([]);
    expect(result.toRemove).toEqual([]);
  });

  it('segna da sostituire i file più recenti del loro caricamento', () => {
    const entry = photo('a.webp', { uploadedAt: 100 });
    expect(compareFolder([file('a.jpg', 101)], [entry]).toReplace).toEqual([
      { file: file('a.jpg', 101), entry },
    ]);
    expect(compareFolder([file('a.jpg', 100)], [entry]).toReplace).toEqual([]);
    expect(compareFolder([file('a.jpg', 999)], [photo('a.webp')]).toReplace).toEqual([]);
  });

  it('segnala due file della cartella con la stessa chiave e non ne carica nessuno', () => {
    const result = compareFolder([file('DSC_1.jpg'), file('dsc_1.png')], []);
    expect(result.conflicts).toEqual([{ key: 'dsc_1.webp', files: ['DSC_1.jpg', 'dsc_1.png'], photos: [] }]);
    expect(result.toUpload).toEqual([]);
  });

  it("segnala due foto dell'album con la stessa chiave, senza mai toglierle o sostituirle", () => {
    const manifest = [
      photo('dsc.webp', { uploadedAt: 1 }),
      photo('dsc-2.webp', { source: 'dsc.webp', uploadedAt: 1 }),
    ];
    const withFile = compareFolder([file('DSC.jpg', 5)], manifest);
    expect(withFile.conflicts).toEqual([
      { key: 'dsc.webp', files: ['DSC.jpg'], photos: ['dsc.webp', 'dsc-2.webp'] },
    ]);
    expect(withFile.toReplace).toEqual([]);
    expect(withFile.toUpload).toEqual([]);
    const withoutFile = compareFolder([file('other.jpg')], manifest);
    expect(withoutFile.toRemove).toEqual([]);
  });

  it("dice quando nessuna foto dell'album è nella cartella", () => {
    expect(compareFolder([file('x.jpg')], [photo('a.webp')]).noMatch).toBe(true);
  });

  it('non propone di togliere niente con una cartella senza immagini', () => {
    const result = compareFolder([file('.DS_Store')], [photo('a.webp')]);
    expect(result.emptyFolder).toBe(true);
    expect(result.toRemove).toEqual([]);
    expect(result.noMatch).toBe(false);
  });

  it('accetta i file scelti senza cartella', () => {
    const loose = { name: 'a.jpg', webkitRelativePath: '', lastModified: 0 };
    expect(compareFolder([loose], []).toUpload).toEqual([loose]);
  });
});

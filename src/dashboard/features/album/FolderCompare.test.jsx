import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { fakeWorker, renderWithQuery } from '../../test-utils.jsx';
import { UploadProvider } from './upload-context.jsx';
import { FolderCompare } from './FolderCompare.jsx';

const c = texts.admin.album.compare;
const file = (name, lastModified = 0) => new File(['x'], name, { type: 'image/jpeg', lastModified });
const process = async () => async () => ({ blob: new Blob(['w']), width: 4, height: 3, uploadedAt: 10 });
const PHOTOS = [
  { name: 'a.webp', width: 4, height: 3, uploadedAt: 1 },
  { name: 'z.webp', width: 4, height: 3, uploadedAt: 1 },
];

function renderCompare(props = {}) {
  const all = {
    slug: 'notte',
    photos: PHOTOS,
    setManifest: vi.fn(() => true),
    onRemove: vi.fn(),
    onReplaced: vi.fn(),
    makeProcessFileImpl: process,
    ...props,
  };
  const view = renderWithQuery(
    <UploadProvider>
      <FolderCompare {...all} />
    </UploadProvider>,
  );
  const rerender = next =>
    view.rerender(
      <UploadProvider>
        <FolderCompare {...all} {...next} />
      </UploadProvider>,
    );
  return { ...all, rerender };
}
const pick = files =>
  fireEvent.change(document.querySelector('input[webkitdirectory]'), { target: { files } });
const section = name => screen.getByRole('heading', { name }).closest('section');

describe('FolderCompare', () => {
  it('picking a folder shows the three lists with their counts', () => {
    renderCompare();
    pick([file('a.jpg', 5), file('b.jpg')]);
    expect(within(section(formatText(c.toUpload, { n: 1 }))).getByText('b.jpg')).toBeTruthy();
    expect(within(section(formatText(c.toRemove, { n: 1 }))).getByText('z.webp')).toBeTruthy();
    expect(within(section(formatText(c.toReplace, { n: 1 }))).getByText('a.jpg')).toBeTruthy();
  });

  it('"Upload all" uploads only the files to upload', async () => {
    const fetchMock = fakeWorker({
      'GET /api/admin/draft/albums/notte/manifest': [PHOTOS],
      'PUT /api/admin/staging/notte/b.webp': { ok: true },
    });
    renderCompare();
    pick([file('a.jpg'), file('b.jpg')]);
    fireEvent.click(screen.getByRole('button', { name: c.uploadAll }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([path]) => path)).toEqual(
        ['/api/admin/staging/notte/b.webp'],
      ),
    );
  });

  it('"Remove" asks onRemove for that photo and removes nothing itself', () => {
    const fetchMock = fakeWorker({});
    const { onRemove } = renderCompare();
    pick([file('a.jpg')]);
    const row = within(section(formatText(c.toRemove, { n: 1 })))
      .getByText('z.webp')
      .closest('li');
    fireEvent.click(within(row).getByRole('button', { name: c.remove }));
    expect(onRemove).toHaveBeenCalledWith('z.webp');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('the lists follow the album', () => {
    const { rerender } = renderCompare();
    pick([file('a.jpg')]);
    expect(screen.getByRole('heading', { name: formatText(c.toRemove, { n: 1 }) })).toBeTruthy();
    rerender({ photos: [PHOTOS[0]] });
    expect(screen.queryByRole('heading', { name: formatText(c.toRemove, { n: 1 }) })).toBeNull();
    expect(screen.getByText(c.match)).toBeTruthy();
  });

  it('with no match the warning shows and every removal stays one by one', () => {
    renderCompare();
    pick([file('x.jpg')]);
    expect(screen.getByText(c.noMatch)).toBeTruthy();
    const removeSection = section(formatText(c.toRemove, { n: 2 }));
    expect(within(removeSection).getAllByRole('button', { name: c.remove })).toHaveLength(2);
    expect(within(removeSection).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name: c.uploadAll }).disabled).toBe(true);
  });

  it('a folder without photos says so and proposes nothing', () => {
    renderCompare();
    pick([new File(['x'], 'notes.txt', { type: 'text/plain' })]);
    expect(screen.getByText(c.empty)).toBeTruthy();
    expect(screen.queryByRole('button', { name: c.remove })).toBeNull();
  });

  it('the button is disabled while disabled is true', () => {
    renderCompare({ disabled: true });
    expect(screen.getByRole('button', { name: c.button }).disabled).toBe(true);
  });
});

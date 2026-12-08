import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { routes } from '../../App.jsx';
import { useSaveQueue } from '../../api/drafts.jsx';
import { keys } from '../../api/queries.js';
import { fakeWorker, installDialogPolyfill, makeQueryClient, Providers } from '../../test-utils.jsx';

// The tests here describe a dashboard without categories, whatever this site's config says
// (AlbumGrouping.test.jsx and CategoriesScreen.test.jsx cover the one with categories).
vi.mock('../../../../config/admin.config.js', () => ({
  adminConfig: { backgroundImageUrl: '', categories: false },
}));

// The browser's compression, replaced: every photo becomes a small WebP.
vi.mock('../../lib/encoder.js', () => ({
  makeProcessDeps: async () => ({
    decode: async () => ({ bitmap: {}, width: 4, height: 3 }),
    encode: async () => new Blob(['w'], { type: 'image/webp' }),
    extractCapturedAt: async () => undefined,
  }),
}));

const t = texts.admin.album;
beforeAll(installDialogPolyfill);

const NOTTE = {
  slug: 'notte',
  title: 'Notte',
  description: 'Cieli',
  coverName: 'b.webp',
  coverWidth: 4,
  coverHeight: 3,
};
const DRAFT = {
  site: { name: 'D', bio: '', hero: null },
  albums: [NOTTE, { slug: 'viaggio', title: 'Viaggio', description: '', coverName: null }],
  hasDraft: false,
};
const STATUS = { hasDraft: false, publishing: false, changes: [] };
const photo = name => ({ name, width: 4, height: 3 });

let queue;
let queryClient;
function QueueSpy() {
  queue = useSaveQueue();
  return null;
}
function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  queryClient = makeQueryClient();
  render(
    <Providers client={queryClient}>
      <QueueSpy />
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}
function worker(extra = {}) {
  return fakeWorker({
    'GET /api/admin/draft': DRAFT,
    'GET /api/admin/draft/status': STATUS,
    'GET /api/admin/draft/albums/notte/manifest': [[photo('a.webp'), photo('b.webp'), photo('c.webp')]],
    'PUT /api/admin/draft/albums': { ok: true },
    'PUT /api/admin/draft/albums/notte/manifest': { ok: true },
    ...extra,
  });
}
const lastPut = (fetchMock, path) => {
  const call = fetchMock.mock.calls.filter(([p, init]) => p === path && init?.method === 'PUT').at(-1);
  return call && JSON.parse(call[1].body);
};
const photoNames = () =>
  [...document.querySelectorAll('.dash-photo img')].map(img => img.getAttribute('src').split('/').pop());

describe('open album', () => {
  it('shows title, subtitle and the photos in order, the cover marked', async () => {
    worker();
    renderAt('/album/notte');
    expect((await screen.findByLabelText(t.titleLabel)).value).toBe('Notte');
    expect(screen.getByLabelText(t.subtitleLabel).value).toBe('Cieli');
    await waitFor(() => expect(photoNames()).toEqual(['a.webp', 'b.webp', 'c.webp']));
    const cover = screen.getByRole('button', {
      name: `${t.coverAsButton} · ${formatText(t.photoLabel, { n: 2 })}`,
    });
    expect(cover.getAttribute('aria-pressed')).toBe('true');
  });

  it('saves title and subtitle as they are typed, never an empty title', async () => {
    const fetchMock = worker();
    renderAt('/album/notte');
    const title = await screen.findByLabelText(t.titleLabel);
    fireEvent.change(title, { target: { value: '' } });
    expect(screen.getByRole('alert').textContent).toBe(t.titleRequired);
    fireEvent.change(title, { target: { value: 'Notte in montagna' } });
    fireEvent.change(screen.getByLabelText(t.subtitleLabel), { target: { value: 'Cieli stellati' } });
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums').albums[0]).toEqual({
      ...NOTTE,
      title: 'Notte in montagna',
      description: 'Cieli stellati',
    });
  });

  it('chooses the cover and keeps its size', async () => {
    const fetchMock = worker({
      'GET /api/admin/draft/albums/notte/manifest': [
        [photo('a.webp'), photo('b.webp'), { name: 'c.webp', width: 1000, height: 1500 }],
      ],
    });
    renderAt('/album/notte');
    fireEvent.click(
      await screen.findByRole('button', {
        name: `${t.coverAsButton} · ${formatText(t.photoLabel, { n: 3 })}`,
      }),
    );
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums').albums[0]).toMatchObject({
      coverName: 'c.webp',
      coverWidth: 1000,
      coverHeight: 1500,
    });
  });

  it('reorders the photos with the arrows', async () => {
    const fetchMock = worker();
    renderAt('/album/notte');
    fireEvent.click(await screen.findByRole('button', { name: texts.admin.albums.reorder }));
    fireEvent.click(screen.getByRole('button', { name: formatText(t.movePhotoEarlier, { n: 3 }) }));
    await waitFor(() => expect(photoNames()).toEqual(['a.webp', 'c.webp', 'b.webp']));
    // The first photo cannot move earlier: its arrow says so but keeps the focus.
    const first = screen.getByRole('button', { name: formatText(t.movePhotoEarlier, { n: 1 }) });
    expect([first.disabled, first.getAttribute('aria-disabled')]).toEqual([false, 'true']);
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums/notte/manifest').map(p => p.name)).toEqual([
      'a.webp',
      'c.webp',
      'b.webp',
    ]);
  });

  it('deletes a photo after a confirmation; deleting the cover clears it', async () => {
    const fetchMock = worker({ 'DELETE /api/admin/staging/notte/b.webp': { ok: true } });
    renderAt('/album/notte');
    fireEvent.click(
      await screen.findByRole('button', { name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}` }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(t.deletePhotoUnpublished);
    fireEvent.click(within(dialog).getByRole('button', { name: t.deletePhoto }));
    await waitFor(() => expect(photoNames()).toEqual(['a.webp', 'c.webp']));
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums/notte/manifest').map(p => p.name)).toEqual([
      'a.webp',
      'c.webp',
    ]);
    // The cover's size goes with it: a size without a cover would not be saved.
    expect(lastPut(fetchMock, '/api/admin/draft/albums').albums[0]).toMatchObject({
      coverName: null,
      coverWidth: null,
      coverHeight: null,
    });
    expect(lastPut(fetchMock, '/api/admin/draft/albums').albums[0].coverName).toBeNull();
    expect(
      fetchMock.mock.calls.some(
        ([path, init]) => path === '/api/admin/staging/notte/b.webp' && init?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('deletes the album after a confirmation and goes back to the gallery', async () => {
    const fetchMock = worker();
    const router = renderAt('/album/notte');
    fireEvent.click(await screen.findByRole('button', { name: t.deleteAlbum }));
    const dialog = await screen.findByRole('alertdialog', {
      name: formatText(t.deleteAlbumTitle, { album: 'Notte' }),
    });
    fireEvent.click(within(dialog).getByRole('button', { name: t.deleteAlbum }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums').albums.map(a => a.slug)).toEqual(['viaggio']);
  });

  it('an album not in the draft says so, with the way back', async () => {
    worker();
    renderAt('/album/altro');
    expect((await screen.findByRole('alert')).textContent).toBe(t.notFound);
    expect(screen.getByRole('link', { name: texts.admin.common.allAlbums }).getAttribute('href')).toBe('/');
  });

  it('reorders the photos by dragging one onto another, dropped on the image', async () => {
    const fetchMock = worker();
    renderAt('/album/notte');
    fireEvent.click(await screen.findByRole('button', { name: texts.admin.albums.reorder }));
    const tiles = document.querySelectorAll('.dash-photo');
    fireEvent.dragStart(tiles[2]);
    fireEvent.drop(tiles[0].querySelector('img'));
    await waitFor(() => expect(photoNames()).toEqual(['c.webp', 'a.webp', 'b.webp']));
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums/notte/manifest').map(p => p.name)).toEqual([
      'c.webp',
      'a.webp',
      'b.webp',
    ]);
  });

  it('after Discard the title shows what is left in the draft, and is not saved back', async () => {
    const fetchMock = worker({
      'GET /api/admin/draft/status': {
        hasDraft: true,
        publishing: false,
        changes: [{ type: 'album-changed', slug: 'notte' }],
      },
      'DELETE /api/admin/draft': { ok: true },
    });
    renderAt('/album/notte');
    const title = await screen.findByLabelText(t.titleLabel);
    fireEvent.change(title, { target: { value: 'Sbagliato' } });
    fireEvent.click(await screen.findByRole('button', { name: texts.admin.publish.discard }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: texts.admin.publish.discardConfirm }));
    await waitFor(() => expect(screen.getByLabelText(t.titleLabel).value).toBe('Notte'));
    fireEvent.change(screen.getByLabelText(t.subtitleLabel), { target: { value: 'Cieli stellati' } });
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/albums').albums[0]).toEqual({
      ...NOTTE,
      description: 'Cieli stellati',
    });
  });

  it('deleting the home image says so, and leaves the home without one (publishing would stop otherwise)', async () => {
    const fetchMock = worker({
      'GET /api/admin/draft': { ...DRAFT, site: { ...DRAFT.site, hero: { album: 'notte', name: 'b.webp' } } },
      'PUT /api/admin/draft/site': { ok: true },
      'DELETE /api/admin/staging/notte/b.webp': { ok: true },
    });
    renderAt('/album/notte');
    fireEvent.click(
      await screen.findByRole('button', { name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}` }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(t.heroGoes);
    fireEvent.click(within(dialog).getByRole('button', { name: t.deletePhoto }));
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/site').hero).toBeNull();
  });

  it('deleting the album of the home image does the same', async () => {
    const fetchMock = worker({
      'GET /api/admin/draft': { ...DRAFT, site: { ...DRAFT.site, hero: { album: 'notte', name: 'a.webp' } } },
      'PUT /api/admin/draft/site': { ok: true },
    });
    renderAt('/album/notte');
    fireEvent.click(await screen.findByRole('button', { name: t.deleteAlbum }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(t.deleteAlbumBody);
    expect(dialog.textContent).toContain(t.heroGoes);
    fireEvent.click(within(dialog).getByRole('button', { name: t.deleteAlbum }));
    await act(() => queue.flush());
    expect(lastPut(fetchMock, '/api/admin/draft/site').hero).toBeNull();
  });

  it('deleting another photo leaves the home image alone', async () => {
    worker({
      'GET /api/admin/draft': { ...DRAFT, site: { ...DRAFT.site, hero: { album: 'notte', name: 'a.webp' } } },
    });
    renderAt('/album/notte');
    fireEvent.click(
      await screen.findByRole('button', { name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}` }),
    );
    expect((await screen.findByRole('alertdialog')).textContent).not.toContain(t.heroGoes);
  });

  it('with a mouse, a photo is dragged straight away: no reorder mode first', async () => {
    worker();
    renderAt('/album/notte');
    await waitFor(() => expect(document.querySelectorAll('.dash-photo')).toHaveLength(3));
    const tiles = document.querySelectorAll('.dash-photo');
    expect(tiles[2].getAttribute('draggable')).toBe('true');
    fireEvent.dragStart(tiles[2]);
    fireEvent.drop(tiles[0].querySelector('img'));
    await waitFor(() =>
      expect(document.querySelectorAll('.dash-photo')[0].querySelector('img').getAttribute('src')).toContain(
        'c.webp',
      ),
    );
  });

  it('keeps the photo arrows for the keyboard without reorder mode, next to cover and delete', async () => {
    worker();
    renderAt('/album/notte');
    expect(
      await screen.findByRole('button', { name: formatText(t.movePhotoEarlier, { n: 2 }) }),
    ).toBeTruthy();
    const remove = screen.getByRole('button', {
      name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}`,
    });
    expect(remove.textContent).toBe('');
    expect(remove.querySelector('svg')).not.toBeNull();
  });

  it('an empty album shows the large drop zone instead of a separate empty message', async () => {
    worker({ 'GET /api/admin/draft/albums/notte/manifest': [[]] });
    renderAt('/album/notte');
    await waitFor(() => expect(document.querySelector('.dash-upload--empty')).not.toBeNull());
    expect(document.querySelector('.dash-upload').textContent).toContain(t.empty);
    expect(document.querySelectorAll('.dash-empty')).toHaveLength(0);
  });

  it('distinguishes a failed manifest read from an empty album and blocks deletion with unknown photos', async () => {
    worker({
      'GET /api/admin/draft/albums/notte/manifest': { status: 500, body: { error: 'STORAGE_ERROR' } },
    });
    renderAt('/album/notte');
    expect((await screen.findByRole('alert')).textContent).toBe(t.manifestError);
    expect(screen.queryByText(t.empty)).toBeNull();
    expect(screen.getByRole('button', { name: t.deleteAlbum }).disabled).toBe(true);
  });

  it('blocks every manifest-dependent action after a refetch fails while stale photos remain visible', async () => {
    const fetchMock = worker({
      'GET /api/admin/draft/albums/notte/manifest': [
        [photo('a.webp'), photo('b.webp')],
        { status: 500, body: { error: 'STORAGE_ERROR' } },
      ],
    });
    renderAt('/album/notte');
    const cover = await screen.findByRole('button', {
      name: `${t.coverAsButton} · ${formatText(t.photoLabel, { n: 2 })}`,
    });
    await act(() => queryClient.refetchQueries({ queryKey: keys.manifest('notte') }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', t.manifestError);
    expect(photoNames()).toEqual(['a.webp', 'b.webp']);
    expect(document.querySelector('input[type=file]').disabled).toBe(true);
    expect(screen.getByRole('button', { name: texts.admin.albums.reorder }).disabled).toBe(true);
    expect(cover.disabled).toBe(true);
    expect(
      screen.getByRole('button', { name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}` })
        .disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: t.deleteAlbum }).disabled).toBe(true);
    expect(
      fetchMock.mock.calls.some(
        ([path, init]) => path === '/api/admin/staging/notte/b.webp' && init?.method === 'DELETE',
      ),
    ).toBe(false);
  });

  it('does not lock photo controls for an interrupted server publication', async () => {
    worker({
      'GET /api/admin/draft/status': {
        hasDraft: true,
        publishing: true,
        changes: [{ type: 'photos-added', slug: 'notte', count: 1 }],
      },
    });
    renderAt('/album/notte');
    expect(
      await screen.findByRole('button', {
        name: `${t.coverAsButton} · ${formatText(t.photoLabel, { n: 2 })}`,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: `${t.coverAsButton} · ${formatText(t.photoLabel, { n: 2 })}` })
        .disabled,
    ).toBe(false);
    expect(
      screen.getByRole('button', { name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}` })
        .disabled,
    ).toBe(false);
  });

  it('locks cover and photo deletion only while this tab is resuming publication', async () => {
    let finish;
    fakeWorker({
      'GET /api/admin/draft': DRAFT,
      'GET /api/admin/draft/status': {
        hasDraft: true,
        publishing: true,
        changes: [{ type: 'photos-added', slug: 'notte', count: 1 }],
      },
      'GET /api/admin/draft/albums/notte/manifest': [[photo('a.webp'), photo('b.webp')]],
      'POST /api/admin/publish': () =>
        new Promise(resolve => {
          finish = () => resolve({ done: true, copied: 0, remaining: 0 });
        }),
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/album/notte'] });
    render(
      <Providers client={makeQueryClient()}>
        <QueueSpy />
        <RouterProvider router={router} />
      </Providers>,
    );

    const cover = await screen.findByRole('button', {
      name: `${t.coverAsButton} · ${formatText(t.photoLabel, { n: 2 })}`,
    });
    const deletePhoto = screen.getByRole('button', {
      name: `${t.deletePhoto} · ${formatText(t.photoLabel, { n: 2 })}`,
    });
    expect(cover.disabled).toBe(false);
    expect(deletePhoto.disabled).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: texts.admin.publish.resume }));
    await waitFor(() => {
      expect(cover.disabled).toBe(true);
      expect(deletePhoto.disabled).toBe(true);
    });
    await act(async () => finish());
    await waitFor(() => {
      expect(cover.disabled).toBe(false);
      expect(deletePhoto.disabled).toBe(false);
    });
  });

  it('shows neither category nor featured when categories are off', async () => {
    worker({ 'GET /api/admin/draft/albums/notte/manifest': [photo('a.webp')] });
    renderAt('/album/notte');
    await screen.findByLabelText(t.titleLabel);
    expect(screen.queryByLabelText(t.categoryLabel)).toBeNull();
    expect(screen.queryByRole('checkbox', { name: t.featuredLabel })).toBeNull();
  });

  describe('compare with a folder', () => {
    const edited = [photo('a.webp'), { ...photo('b.webp'), uploadedAt: 1 }, photo('c.webp')];
    const replaceB = async () => {
      await screen.findByRole('button', { name: t.compare.button });
      fireEvent.change(document.querySelector('input[webkitdirectory]'), {
        target: { files: [new File(['x'], 'b.jpg', { type: 'image/jpeg', lastModified: 5 })] },
      });
      fireEvent.click(screen.getByRole('button', { name: t.compare.replaceAll }));
    };

    it('replacing the cover moves the cover to the new photo', async () => {
      const fetchMock = worker({
        'GET /api/admin/draft/albums/notte/manifest': [edited],
        'PUT /api/admin/staging/notte/b-2.webp': { ok: true },
        'DELETE /api/admin/staging/notte/b.webp': { ok: true },
      });
      renderAt('/album/notte');
      await replaceB();
      await screen.findByText(t.uploadSuccessOne, { selector: 'p' });
      await act(() => queue.flush());
      expect(lastPut(fetchMock, '/api/admin/draft/albums/notte/manifest').map(p => p.name)).toEqual([
        'a.webp',
        'b-2.webp',
        'c.webp',
      ]);
      expect(lastPut(fetchMock, '/api/admin/draft/albums').albums[0]).toMatchObject({
        coverName: 'b-2.webp',
        coverWidth: 4,
        coverHeight: 3,
      });
      expect(
        fetchMock.mock.calls.some(
          ([path, init]) => path === '/api/admin/staging/notte/b.webp' && init?.method === 'DELETE',
        ),
      ).toBe(true);
    });

    it('replacing the home image moves the home image', async () => {
      const fetchMock = worker({
        'GET /api/admin/draft': {
          ...DRAFT,
          site: { ...DRAFT.site, hero: { album: 'notte', name: 'b.webp' } },
        },
        'GET /api/admin/draft/albums/notte/manifest': [edited],
        'PUT /api/admin/staging/notte/b-2.webp': { ok: true },
        'DELETE /api/admin/staging/notte/b.webp': { ok: true },
        'PUT /api/admin/draft/site': { ok: true },
      });
      renderAt('/album/notte');
      await replaceB();
      await screen.findByText(t.uploadSuccessOne, { selector: 'p' });
      await act(() => queue.flush());
      expect(lastPut(fetchMock, '/api/admin/draft/site').hero).toEqual({ album: 'notte', name: 'b-2.webp' });
    });
  });
});

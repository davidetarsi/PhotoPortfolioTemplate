import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { texts } from '../../../../config/texts.config.js';
import { fakeWorker, renderWithQuery } from '../../test-utils.jsx';
import { UploadProvider, useUpload } from './upload-context.jsx';

const t = texts.admin.album;
const file = new File(['x'], 'bosco.jpg', { type: 'image/jpeg' });
const process = async () => async () => ({ blob: new Blob(['webp']), width: 4, height: 3, uploadedAt: 1 });
const worker = answers => fakeWorker({ 'GET /api/admin/draft/albums/notte/manifest': [[]], ...answers });

function Job({ setManifest }) {
  const upload = useUpload('notte');
  return (
    <>
      <button
        type="button"
        onClick={() =>
          upload.start({
            files: [file],
            photos: [{ name: 'a.webp', width: 4, height: 3 }],
            setManifest,
            makeProcessFileImpl: process,
          })
        }
      >
        Start upload
      </button>
      <output>{upload.rows.map(row => `${row.name}:${row.phase}`).join(',')}</output>
      {upload.summary && <p data-testid="summary">{upload.summary.text}</p>}
    </>
  );
}

describe('upload context', () => {
  it('keeps the active job and its completed outcome when the album consumer unmounts', async () => {
    let finish;
    worker({
      'PUT /api/admin/staging/notte/bosco.webp': () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    });
    const setManifest = vi.fn(() => true);
    const first = renderWithQuery(
      <UploadProvider>
        <Job setManifest={setManifest} />
      </UploadProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start upload' }));
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(screen.getByRole('status', { name: t.uploadAnnouncementLabel }).textContent).toContain(
      t.uploadStartedOne,
    );
    expect(screen.getByRole('status', { name: t.uploadAnnouncementLabel }).textContent).toContain(
      t.uploadProgress.replace('{nome}', 'bosco.webp').replace('{fase}', t.uploadPhases.uploading),
    );

    first.rerender(<UploadProvider>{null}</UploadProvider>);
    await act(async () => {
      await finish(new Response('{"ok":true}', { status: 200 }));
    });
    first.rerender(
      <UploadProvider>
        <Job setManifest={setManifest} />
      </UploadProvider>,
    );
    expect((await screen.findByTestId('summary')).textContent).toContain(t.uploadSuccessOne);
  });

  it('starts with no upload result after the dashboard provider is recreated', async () => {
    worker({ 'PUT /api/admin/staging/notte/bosco.webp': { ok: true } });
    const first = renderWithQuery(
      <UploadProvider>
        <Job setManifest={vi.fn(() => true)} />
      </UploadProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start upload' }));
    expect((await screen.findByTestId('summary')).textContent).toContain(t.uploadSuccessOne);
    first.unmount();

    renderWithQuery(
      <UploadProvider>
        <Job setManifest={vi.fn(() => true)} />
      </UploadProvider>,
    );
    expect(screen.queryByTestId('summary')).toBeNull();
  });

  it('start mette la sostituta al posto della vecchia nella bozza e la segnala', async () => {
    worker({
      'GET /api/admin/draft/albums/notte/manifest': [
        [
          { name: 'a.webp', width: 4, height: 3 },
          { name: 'bosco.webp', width: 4, height: 3 },
          { name: 'c.webp', width: 4, height: 3 },
        ],
      ],
      'PUT /api/admin/staging/notte/bosco-2.webp': { ok: true },
    });
    let draft = ['a.webp', 'bosco.webp', 'c.webp'].map(name => ({ name, width: 4, height: 3 }));
    const setManifest = vi.fn(update => {
      draft = update(draft);
      return true;
    });
    const onReplaced = vi.fn();
    function Replace() {
      const upload = useUpload('notte');
      return (
        <button
          type="button"
          onClick={() =>
            upload.start({
              files: [file],
              setManifest,
              makeProcessFileImpl: process,
              replaces: new Map([[file, 'bosco.webp']]),
              onReplaced,
            })
          }
        >
          Replace
        </button>
      );
    }
    renderWithQuery(
      <UploadProvider>
        <Replace />
      </UploadProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await waitFor(() =>
      expect(onReplaced).toHaveBeenCalledWith([
        { from: 'bosco.webp', to: 'bosco-2.webp', width: 4, height: 3 },
      ]),
    );
    expect(draft.map(photo => photo.name)).toEqual(['a.webp', 'bosco-2.webp', 'c.webp']);
    expect(draft[1].source).toBe('bosco.webp');
  });

  it('a replacement that fails is not offered again as a plain upload', async () => {
    worker({
      'GET /api/admin/draft/albums/notte/manifest': [[{ name: 'bosco.webp', width: 4, height: 3 }]],
      'PUT /api/admin/staging/notte/bosco-2.webp': { status: 500, body: { error: 'BOOM' } },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let summary;
    function Replace() {
      const upload = useUpload('notte');
      summary = upload.summary;
      return (
        <button
          type="button"
          onClick={() =>
            upload.start({
              files: [file],
              setManifest: () => true,
              makeProcessFileImpl: process,
              replaces: new Map([[file, 'bosco.webp']]),
            })
          }
        >
          Replace
        </button>
      );
    }
    renderWithQuery(
      <UploadProvider>
        <Replace />
      </UploadProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await waitFor(() => expect(summary?.tone).toBe('error'));
    expect(summary.retry).toEqual([]);
  });
});

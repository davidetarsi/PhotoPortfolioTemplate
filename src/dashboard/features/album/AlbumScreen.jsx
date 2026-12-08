import { useState } from 'react';
import { useIsMutating } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { moveItem } from '../../lib/sortable.js';
import { request } from '../../api/client.js';
import { useAlbums, useManifest, useSite } from '../../api/drafts.jsx';
import { useIsPublishing } from '../../api/queries.js';
import { Button } from '../../ui/Button.jsx';
import { ConfirmDialog } from '../../ui/ConfirmDialog.jsx';
import { AlbumDetails } from './AlbumDetails.jsx';
import { AlbumGrouping } from './AlbumGrouping.jsx';
import { categoriesEnabled, featuredCount } from '../../lib/categories.js';
import { PhotoGrid } from './PhotoGrid.jsx';
import { UploadPanel } from './UploadPanel.jsx';
import { FolderCompare } from './FolderCompare.jsx';
import { photoCount } from '../../lib/album-summary.js';
import './album.css';

const t = texts.admin.album;

/**
 * An open album: title and subtitle, its photos (cover, order, delete), delete the album.
 * Every change goes to the draft; the site changes only when it is published.
 */
export function AlbumScreen() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { albums, categories, setAlbums, isPending: albumsPending } = useAlbums();
  const { photos, setManifest, isError: manifestError } = useManifest(slug);
  const { site, setSite } = useSite();
  const publishing = useIsPublishing();
  // An upload still running would add its photos to the album after it is deleted.
  const uploading = useIsMutating({ mutationKey: ['draft-save', 'upload', slug] }) > 0;
  const [reordering, setReordering] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(null);
  const [deletingAlbum, setDeletingAlbum] = useState(false);

  const album = albums?.find(item => item.slug === slug);
  if (albumsPending) return null;
  if (!album) {
    return (
      <section>
        <Link to="/" className="dash-back">
          {texts.admin.common.allAlbums}
        </Link>
        <p className="dash-empty" role="alert">
          {t.notFound}
        </p>
      </section>
    );
  }

  // Changes are functions of the latest list: quick successive changes never undo each other.
  const updateAlbum = fields =>
    setAlbums(prev => prev.map(item => (item.slug === slug ? { ...item, ...fields } : item)));

  const heroHere = site?.hero?.album === slug;
  const isHero = name => heroHere && site.hero.name === name;
  const clearHero = () => setSite(prev => ({ ...prev, hero: null }), { now: true });

  const deletePhoto = name => {
    if (manifestError || !photos) return;
    if (isHero(name)) clearHero();
    setManifest(prev => prev.filter(photo => photo.name !== name));
    if (album.coverName === name) updateAlbum({ coverName: null, coverWidth: null, coverHeight: null });
    // A photo still waiting to be published is removed from the waiting area now; a
    // published one is removed from the site when the draft is published.
    request(`/api/admin/staging/${slug}/${encodeURIComponent(name)}`, { method: 'DELETE' }).catch(() => {});
    setDeletingPhoto(null);
  };

  // A photo replaced from the folder: the cover and the home image follow it, and the old
  // photo's waiting copy goes, as when it is deleted.
  const followReplaced = pairs => {
    for (const { from, to, width, height } of pairs) {
      setAlbums(prev =>
        prev.map(item =>
          item.slug === slug && item.coverName === from
            ? { ...item, coverName: to, coverWidth: width, coverHeight: height }
            : item,
        ),
      );
      if (isHero(from)) setSite(prev => ({ ...prev, hero: { ...prev.hero, name: to } }), { now: true });
      request(`/api/admin/staging/${slug}/${encodeURIComponent(from)}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const deleteAlbum = () => {
    if (manifestError || !photos) return;
    if (heroHere) clearHero();
    setAlbums(prev => prev.filter(item => item.slug !== slug), { now: true });
    setDeletingAlbum(false);
    navigate('/');
  };

  return (
    <section className="dash-album" aria-labelledby="dash-album-title">
      <Link to="/" className="dash-back">
        {texts.admin.common.allAlbums}
      </Link>
      <h1 id="dash-album-title" className="visually-hidden">
        {album.title}
      </h1>
      <AlbumDetails album={album} onChange={updateAlbum} />
      {categoriesEnabled() && (
        <AlbumGrouping
          album={album}
          categories={categories ?? []}
          featuredTotal={featuredCount(albums)}
          onChange={updateAlbum}
        />
      )}

      <div className="dash-screen-head">
        {/* An empty album says so in the upload zone, once. */}
        <p className="dash-label">{photos?.length ? photoCount(photos.length) : ''}</p>
        <div className="dash-screen-head__actions">
          {/* Touch screens cannot drag: there "Reorder" shows the arrows. With a mouse the
              photos are always draggable, and the button is hidden (album.css). */}
          {photos?.length > 1 && (
            <Button
              className="dash-touch-only"
              onClick={() => setReordering(value => !value)}
              aria-pressed={reordering}
              disabled={manifestError}
            >
              {reordering ? texts.admin.albums.reorderDone : texts.admin.albums.reorder}
            </Button>
          )}
        </div>
      </div>

      {photos && (
        <FolderCompare
          slug={slug}
          photos={photos}
          setManifest={setManifest}
          disabled={manifestError}
          onRemove={name => {
            if (!manifestError) setDeletingPhoto(name);
          }}
          onReplaced={followReplaced}
        />
      )}
      {photos && (
        <UploadPanel
          slug={slug}
          setManifest={setManifest}
          disabled={manifestError}
          empty={photos.length === 0}
        />
      )}
      {manifestError && (
        <p className="dash-form__error" role="alert">
          {t.manifestError}
        </p>
      )}
      {photos?.length > 0 && (
        <PhotoGrid
          slug={slug}
          photos={photos}
          coverName={album.coverName}
          reordering={reordering && !manifestError}
          disabled={manifestError || publishing}
          onMove={(from, to) => {
            if (!manifestError) setManifest(prev => moveItem(prev, from, to));
          }}
          onCover={name => {
            // The size lets the public page give the cover its shape before it loads.
            const cover = photos.find(photo => photo.name === name);
            if (!manifestError && cover)
              updateAlbum({ coverName: name, coverWidth: cover.width, coverHeight: cover.height });
          }}
          onDelete={name => {
            if (!manifestError) setDeletingPhoto(name);
          }}
        />
      )}

      <div className="dash-album__danger">
        <Button
          variant="danger"
          onClick={() => setDeletingAlbum(true)}
          disabled={!photos || manifestError || publishing || uploading}
        >
          {t.deleteAlbum}
        </Button>
      </div>

      <ConfirmDialog
        open={deletingPhoto !== null}
        title={formatText(t.confirmDeletePhoto, { nome: deletingPhoto ?? '' })}
        body={`${t.deletePhotoBody} ${t.deletePhotoUnpublished}${isHero(deletingPhoto) ? ` ${t.heroGoes}` : ''}`}
        confirmLabel={t.deletePhoto}
        cancelLabel={t.cancel}
        onConfirm={() => deletePhoto(deletingPhoto)}
        onCancel={() => setDeletingPhoto(null)}
      />
      <ConfirmDialog
        open={deletingAlbum}
        title={formatText(t.deleteAlbumTitle, { album: album.title })}
        body={heroHere ? `${t.deleteAlbumBody} ${t.heroGoes}` : t.deleteAlbumBody}
        confirmLabel={t.deleteAlbum}
        cancelLabel={t.cancel}
        onConfirm={deleteAlbum}
        onCancel={() => setDeletingAlbum(false)}
      />
    </section>
  );
}

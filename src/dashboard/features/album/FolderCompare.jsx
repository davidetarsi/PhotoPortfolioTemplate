import { useId, useRef, useState } from 'react';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { useIsPublishing } from '../../api/queries.js';
import { compareFolder } from '../../lib/folder-compare.js';
import { Button } from '../../ui/Button.jsx';
import { useUpload } from './upload-context.jsx';

const c = texts.admin.album.compare;

/** One list of the comparison, with its heading and an optional action for all. */
function Group({ title, action, children }) {
  const id = useId();
  return (
    <section className="dash-compare__group" aria-labelledby={id}>
      <div className="dash-compare__group-head">
        <h3 id={id}>{title}</h3>
        {action}
      </div>
      <ul>{children}</ul>
    </section>
  );
}

/**
 * Compares the album with a folder the owner keeps (e.g. a Lightroom publish folder): what
 * to upload, what is no longer there, what was edited after its upload. Only the picked
 * files are kept: the lists are computed again from the album at every render, so an
 * action never works on a list that is out of date.
 */
export function FolderCompare({
  slug,
  photos,
  setManifest,
  disabled: unavailable = false,
  onRemove,
  onReplaced,
  makeProcessFileImpl,
}) {
  const publishing = useIsPublishing();
  const { uploading, start } = useUpload(slug);
  const [files, setFiles] = useState(null);
  const input = useRef(null);
  const titleId = useId();
  const disabled = unavailable || publishing || uploading;

  const result = files && compareFolder(files, photos);
  const folder = files?.[0]?.webkitRelativePath?.split('/')[0];
  const nothingToDo =
    result &&
    !result.emptyFolder &&
    !result.toUpload.length &&
    !result.toRemove.length &&
    !result.toReplace.length &&
    !result.conflicts.length;

  return (
    <div className="dash-compare">
      <Button onClick={() => input.current?.click()} disabled={disabled}>
        {c.button}
      </Button>
      <input
        ref={input}
        type="file"
        webkitdirectory=""
        multiple
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={event => {
          setFiles([...event.target.files]);
          event.target.value = '';
        }}
      />
      {result && (
        <section className="dash-compare__result" aria-labelledby={titleId}>
          <div className="dash-compare__head">
            <h2 id={titleId}>{folder ? formatText(c.title, { cartella: folder }) : c.button}</h2>
            <Button onClick={() => setFiles(null)}>{c.close}</Button>
          </div>
          {result.emptyFolder && <p>{c.empty}</p>}
          {nothingToDo && <p className="dash-compare__ok">{c.match}</p>}
          {result.noMatch && (
            <p className="dash-compare__warning" role="alert">
              {c.noMatch}
            </p>
          )}
          {result.toUpload.length > 0 && (
            <Group
              title={formatText(c.toUpload, { n: result.toUpload.length })}
              action={
                <Button
                  variant="primary"
                  disabled={disabled || result.noMatch}
                  onClick={() => start({ files: result.toUpload, setManifest, makeProcessFileImpl })}
                >
                  {c.uploadAll}
                </Button>
              }
            >
              {result.toUpload.map(file => (
                <li key={file.name}>{file.name}</li>
              ))}
            </Group>
          )}
          {result.toReplace.length > 0 && (
            <Group
              title={formatText(c.toReplace, { n: result.toReplace.length })}
              action={
                <Button
                  disabled={disabled}
                  onClick={() =>
                    start({
                      files: result.toReplace.map(item => item.file),
                      replaces: new Map(result.toReplace.map(item => [item.file, item.entry.name])),
                      onReplaced,
                      setManifest,
                      makeProcessFileImpl,
                    })
                  }
                >
                  {c.replaceAll}
                </Button>
              }
            >
              {result.toReplace.map(({ file }) => (
                <li key={file.name}>{file.name}</li>
              ))}
            </Group>
          )}
          {result.toRemove.length > 0 && (
            <Group title={formatText(c.toRemove, { n: result.toRemove.length })}>
              {result.toRemove.map(entry => (
                <li key={entry.name}>
                  <span>{entry.name}</span>
                  <Button variant="danger" disabled={disabled} onClick={() => onRemove(entry.name)}>
                    {c.remove}
                  </Button>
                </li>
              ))}
            </Group>
          )}
          {result.conflicts.length > 0 && (
            <Group title={c.conflicts}>
              {result.conflicts.map(conflict => (
                <li key={conflict.key}>{[...conflict.files, ...conflict.photos].join(' · ')}</li>
              ))}
            </Group>
          )}
        </section>
      )}
    </div>
  );
}

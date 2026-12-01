import { useState, useRef, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { AbcViewer } from './abc-viewer';
import { AbcPlayer } from './abc-player';
import { TuneForm } from './tune-form';
import { LabelEditor } from './label-editor';
import { AttachmentList } from './attachment-list';
import { AttachmentUpload } from './attachment-upload';
import { AudioRecorder } from './audio-recorder';
import { TuneNotes } from './tune-notes';
import { parseYouTube } from '../../lib/youtube';
import { YouTubeEmbed } from '../common/youtube-embed';
import { SheetMusicViewer } from './sheet-music-viewer';
import { InstrumentProgress } from '../instruments/progress-tracker';
import { useAttachments, getFileUrl } from '../../hooks/use-attachments';
import { recognizeFile, abcFillPatch } from '../../lib/sheet-music-abc';
import { getDefaultInstrument, saveDefaultInstrument } from '../../hooks/use-practice';
import { useSetTunes } from '../../hooks/use-sets';
import { normalizeSetName, setHref, setReadiness } from '../../lib/sets';
import { SetWarningBadge } from '../set/set-warning';
import { buildAbcString, getDefaultTempo } from '../../lib/abc-utils';
import { showTempo } from '../../lib/tempo-units';
import { addKnownSet } from '../../lib/tag-store';
import { useConnectivity } from '../../lib/connectivity';
import { OfflineBanner } from '../common/offline-banner';
import { ConfirmDialog } from '../common/dialog';

const SOURCE_HOSTS = [
  { match: ['thesession.org'], label: 'The Session' },
  { match: ['youtube.com', 'm.youtube.com', 'youtu.be'], label: 'YouTube' },
  { match: ['soundcloud.com', 'on.soundcloud.com'], label: 'SoundCloud' },
  { match: ['abcnotation.com'], label: 'abcnotation.com' },
];

function sourceLabel(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return SOURCE_HOSTS.find(s => s.match.includes(host))?.label || 'Source';
  } catch {
    return 'Source';
  }
}

function getExternalLink(tune) {
  if (tune.session_id > 0 || tune.session_url || (tune.source_url && tune.source_url.includes('thesession.org'))) {
    return {
      href: tune.session_url || tune.source_url || `https://thesession.org/tunes/${tune.session_id}`,
      label: `View on The Session${tune.session_id > 0 ? ` (#${tune.session_id})` : ''}`,
    };
  }
  if (tune.source_url) {
    return { href: tune.source_url, label: sourceLabel(tune.source_url) };
  }
  return null;
}

export function TuneDetail({ tune, onUpdate, onDelete, userInstruments, onAddInstrumentToProfile }) {
  const [editing, setEditing] = useState(false);
  const [confirmRemoveSet, setConfirmRemoveSet] = useState(false);
  const [addingSet, setAddingSet] = useState(false);
  const [newSetName, setNewSetName] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [uploadUrl, setUploadUrl] = useState('');
  const [showRecorder, setShowRecorder] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickingInstrument, setPickingInstrument] = useState(false);
  const practiceMenuRef = useRef(null);
  const [transpose, setTranspose] = useState(tune.transpose || 0);
  const [cursorKey, setCursorKey] = useState(null); // note the player is on, for the score's band

  // Close the practice instrument dropdown on outside click
  useEffect(() => {
    if (!pickingInstrument) return;
    const handler = (e) => {
      if (practiceMenuRef.current && !practiceMenuRef.current.contains(e.target)) {
        setPickingInstrument(false);
      }
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [pickingInstrument]);
  const { attachments, loading: attachmentsLoading, upload, update: updateAttachment, remove, setMainSource, mainSource } = useAttachments(tune.id);
  const { isOffline } = useConnectivity();

  // ABC from a picture/PDF attachment, one at a time. The result is shown next to the
  // attachment for the user to accept; accepting fills only the tune's empty fields.
  // parsing: { id, status: 'parsing' | 'ready' | 'error', abc, error }
  const [parsing, setParsing] = useState(null);
  const parseAttachment = async (attachment, file) => {
    setParsing({ id: attachment.id, status: 'parsing' });
    try {
      const source = file || new File([await (await fetch(getFileUrl(attachment))).blob()], attachment.file);
      setParsing({ id: attachment.id, status: 'ready', abc: await recognizeFile(source) });
    } catch (err) {
      console.error('ABC recognition failed:', err);
      setParsing({ id: attachment.id, status: 'error', error: err.message || 'Parsing failed.' });
    }
  };
  const acceptParsed = async () => {
    const patch = abcFillPatch(tune, parsing.abc);
    if (Object.keys(patch).length) await onUpdate(patch);
    setParsing(null);
  };
  const canParse = !tune.abc && !isOffline && parsing?.status !== 'parsing';
  const uploadAndParse = async (data) => {
    const record = await upload(data);
    if (data.parseAbc) parseAttachment(record, data.file);
    return record;
  };

  const allInstruments = [...new Set([...Object.keys(tune.instruments || {}), ...(userInstruments || [])])];

  const practiceWithInstrument = (inst) => {
    saveDefaultInstrument(inst);
    route(`/practice?tune=${tune.id}`);
  };

  const setLabel = (tune.labels || []).find(l => l.type === 'set');

  // Readiness of the whole set, judged on the instrument the user practises
  // with by default — surfaced as a small marker next to the set name.
  const setTunes = useSetTunes(setLabel ? normalizeSetName(setLabel.value) : null);
  const savedInstrument = getDefaultInstrument();
  const readinessInstrument = allInstruments.includes(savedInstrument)
    ? savedInstrument
    : (allInstruments[0] || '');
  const setReady = setTunes && setTunes.length > 1 && readinessInstrument
    ? setReadiness(setTunes.map(t => (t.id === tune.id ? tune : t)), readinessInstrument)
    : null;

  const handleRemoveSet = async () => {
    const updated = (tune.labels || []).filter(l => l.type !== 'set');
    await onUpdate({ labels: updated });
    setConfirmRemoveSet(false);
  };

  const handleAddSet = async (val) => {
    const v = (typeof val === 'string' ? val : newSetName).trim();
    if (!v) return;
    addKnownSet(v);
    const updated = [...(tune.labels || []).filter(l => l.type !== 'set'), { type: 'set', value: v, order: 1 }];
    await onUpdate({ labels: updated });
    setNewSetName('');
    setAddingSet(false);
  };

  const fullAbc = tune.abc
    ? buildAbcString(tune.title, tune.type, tune.setting_key, tune.abc)
    : null;

  const labelEditorProps = {
    labels: tune.labels || [],
    onUpdate: (labels) => onUpdate({ labels }),
    setLabel,
    addingSet,
    onStartAddSet: () => setAddingSet(true),
    onCancelAddSet: () => { setAddingSet(false); setNewSetName(''); },
    newSetName,
    onSetNameInput: setNewSetName,
    onAddSet: handleAddSet,
  };

  const handleUpdate = async (data) => {
    await onUpdate(data);
    setEditing(false);
  };

  if (editing) {
    return (
      <div>
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-xl font-bold text-gray-900">Edit tune</h2>
          <button
            onClick={() => setEditing(false)}
            class="text-sm text-gray-500 hover:text-gray-700"
          >
            Cancel
          </button>
        </div>
        <OfflineBanner message="Editing is unavailable offline." />
        <TuneForm initial={tune} onSubmit={handleUpdate} submitLabel="Update" />
      </div>
    );
  }

  return (
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <h1 class="text-2xl font-bold text-gray-900">{tune.title}</h1>
          {setLabel && (
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-sm text-gray-400">
                part of{' '}
                <a
                  href={setHref(setLabel.value)}
                  class="text-gray-600 font-medium no-underline hover:text-blue-600 hover:underline"
                >{setLabel.value}</a>{' '}
                set
              </span>
              <SetWarningBadge readiness={setReady} setName={setLabel.value} />
              {confirmRemoveSet ? (
                <span class="flex items-center gap-1 text-xs">
                  <button onClick={handleRemoveSet} class="text-red-500 hover:underline cursor-pointer">remove</button>
                  <button onClick={() => setConfirmRemoveSet(false)} class="text-gray-400 hover:underline cursor-pointer">cancel</button>
                </span>
              ) : (
                <button
                  onClick={() => setConfirmRemoveSet(true)}
                  disabled={isOffline}
                  class="text-gray-300 hover:text-red-400 cursor-pointer text-xs leading-none disabled:opacity-40 disabled:cursor-not-allowed"
                  title={isOffline ? 'Unavailable offline' : 'Remove from set'}
                >&times;</button>
              )}
            </div>
          )}
          <div class="flex items-center gap-3 mt-1 text-sm text-gray-500">
            {tune.type && <span class="capitalize">{tune.type}</span>}
            {tune.setting_key && <span>Key: {tune.setting_key}</span>}
            {tune.canonical_tempo > 0 && <span>{showTempo(tune.canonical_tempo, tune.type)} BPM</span>}
            {tune.author && <span>by {tune.author}</span>}
          </div>
          <div class="mt-2 hidden lg:block">
            <LabelEditor {...labelEditorProps} />
          </div>
        </div>
        <div class="flex flex-col items-end gap-2">
          <div class="flex gap-2">
              <div class="relative" ref={practiceMenuRef}>
                <button
                  onClick={() => {
                    if (allInstruments.length <= 1) {
                      practiceWithInstrument(allInstruments[0] || '');
                    } else {
                      setPickingInstrument(!pickingInstrument);
                    }
                  }}
                  class="px-3 py-1.5 text-sm bg-brand-600 text-white rounded-md hover:bg-brand-700 cursor-pointer"
                >
                  Practice
                </button>
                {pickingInstrument && (
                  <div class="absolute left-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-20 py-1 min-w-36">
                    {allInstruments.map(inst => (
                      <button
                        key={inst}
                        onClick={() => practiceWithInstrument(inst)}
                        class="block w-full px-4 py-2 text-sm text-left capitalize cursor-pointer text-gray-700 hover:bg-gray-100"
                      >
                        {inst}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                onClick={() => setEditing(true)}
                disabled={isOffline}
                class="px-2 lg:px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                title={isOffline ? 'Unavailable offline' : 'Edit'}
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
                </svg>
                <span class="hidden lg:inline">Edit</span>
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                disabled={isOffline}
                class="px-2 lg:px-3 py-1.5 text-sm border border-red-300 text-red-600 rounded-md hover:bg-red-50 cursor-pointer flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                title={isOffline ? 'Unavailable offline' : 'Delete'}
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                </svg>
                <span class="hidden lg:inline">Delete</span>
              </button>
          </div>
        </div>
      </div>

      {/* Sheet Music */}
      {mainSource ? (
        <div class="bg-white lg:rounded-lg lg:border lg:border-gray-200 lg:p-4">
          <SheetMusicViewer attachment={mainSource} />
          {fullAbc && (
            <div class="mt-3">
              <AbcPlayer abc={fullAbc} defaultTempo={tune.practice_tempo || tune.canonical_tempo || getDefaultTempo(tune.type)} transpose={transpose} />
            </div>
          )}
        </div>
      ) : fullAbc ? (
        <div class="bg-white lg:rounded-lg lg:border lg:border-gray-200 lg:p-4 abc-full-bleed">
          <AbcViewer
            abc={fullAbc}
            transpose={transpose}
            onTransposeChange={setTranspose}
            savedTranspose={tune.transpose || 0}
            onSave={(val) => onUpdate({ transpose: val })}
            cursorKey={cursorKey}
          />
          <div class="mt-3">
            <AbcPlayer abc={fullAbc} defaultTempo={tune.practice_tempo || tune.canonical_tempo || getDefaultTempo(tune.type)} transpose={transpose} onCursor={setCursorKey} />
          </div>
        </div>
      ) : null}

      {/* Tags — mobile only, above instruments */}
      <div class="lg:hidden space-y-3">
        <LabelEditor {...labelEditorProps} />
      </div>

      {/* Instrument progress */}
      <div class="bg-white rounded-lg border border-gray-200 p-4">
        <h3 class="text-sm font-medium text-gray-700 mb-3">Instrument progress</h3>
        <InstrumentProgress
          instruments={tune.instruments || {}}
          userInstruments={userInstruments || []}
          defaultTargetTempo={tune.practice_tempo || tune.canonical_tempo || getDefaultTempo(tune.type)}
          tuneType={tune.type}
          onUpdate={(instruments) => onUpdate({ instruments })}
          onPractice={practiceWithInstrument}
          onAddToProfile={onAddInstrumentToProfile}
        />
      </div>

      {/* Notes */}
      <TuneNotes
        notes={tune.notes}
        attachments={attachments}
        onAddAsAttachment={isOffline ? undefined : (url) => { setUploadUrl(url); setShowUpload(true); }}
        onSave={(notes) => onUpdate({ notes })}
      />

      {/* Attachments */}
      <div class="bg-white rounded-lg border border-gray-200 p-4">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-sm font-medium text-gray-700">
            Attachments{attachments.length > 0 && ` (${attachments.length})`}
          </h3>
          <div class="flex items-center gap-2">
            <button
              onClick={() => setShowRecorder(true)}
              disabled={isOffline}
              title={isOffline ? 'Unavailable offline' : undefined}
              class="text-sm text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Record
            </button>
            <span class="text-gray-300">|</span>
            <button
              onClick={() => setShowUpload(true)}
              disabled={isOffline}
              title={isOffline ? 'Unavailable offline' : undefined}
              class="text-sm text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Add
            </button>
          </div>
        </div>
        {attachmentsLoading ? (
          <p class="text-sm text-gray-400">Loading...</p>
        ) : attachments.length === 0 ? (
          <p class="text-sm text-gray-400">No attachments yet.</p>
        ) : (
          <AttachmentList
            tuneType={tune.type}
            attachments={attachments}
            onDelete={remove}
            onSetMainSource={setMainSource}
            onUpdate={updateAttachment}
            onParseAbc={!tune.abc && !isOffline ? parseAttachment : undefined}
            parsing={parsing}
            parsedFills={parsing?.status === 'ready' ? abcFillPatch(tune, parsing.abc) : null}
            parsedTempo={tune.practice_tempo || tune.canonical_tempo || getDefaultTempo(tune.type)}
            onAcceptParsed={acceptParsed}
            onDiscardParsed={() => setParsing(null)}
          />
        )}
      </div>

      {showUpload && (
        <AttachmentUpload
          tuneType={tune.type}
          onUpload={uploadAndParse}
          offerParseAbc={canParse}
          initialUrl={uploadUrl}
          onClose={() => { setShowUpload(false); setUploadUrl(''); }}
        />
      )}

      {showRecorder && (
        <AudioRecorder onUpload={upload} tuneType={tune.type} onClose={() => setShowRecorder(false)} />
      )}

      {/* External links */}
      {(() => {
        const link = getExternalLink(tune);
        if (!link) return null;
        const youtube = parseYouTube(link.href);
        return (
          <div class="space-y-2">
            <a
              href={link.href}
              target="_blank"
              rel="noopener"
              class="text-sm text-blue-600 hover:underline inline-block"
            >
              {link.label}
            </a>
            {youtube && !isOffline && (
              <div class="max-w-md">
                <YouTubeEmbed videoId={youtube.id} start={youtube.start} title={link.label} />
              </div>
            )}
          </div>
        );
      })()}

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete ${tune.title}?`}
          message="This tune and all its practice history will be permanently removed from your collection."
          onConfirm={onDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}

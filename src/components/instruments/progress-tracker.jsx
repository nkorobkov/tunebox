import { useState } from 'preact/hooks';
import { useConnectivity } from '../../lib/connectivity';
import { showTempo, fromBeats } from '../../lib/tempo-units';

// `onAddToProfile(name)` (optional) is called when an instrument typed in via
// "Other..." isn't in the user's profile yet, so it joins their instrument list.
// Tempos are stored in quarter notes and shown/typed in beats for `tuneType` (lib/tempo-units.js).
export function InstrumentProgress({ instruments, userInstruments, defaultTargetTempo = 0, tuneType, onUpdate, onPractice, onAddToProfile }) {
  const [adding, setAdding] = useState(false);
  const [newInstrument, setNewInstrument] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const { isOffline } = useConnectivity();
  const offlineTitle = isOffline ? 'Unavailable offline' : undefined;

  const handleAdd = async () => {
    const typed = newInstrument.trim();
    // Reuse the profile's spelling when it's just a case difference ("fiddle" → "Fiddle").
    const name = userInstruments.find(i => i.toLowerCase() === typed.toLowerCase()) || typed;
    if (!name || instruments[name]) return;
    const updated = { ...instruments, [name]: { keys: [], current_tempo: 0, target_tempo: defaultTargetTempo || 0 } };
    await onUpdate(updated);
    if (onAddToProfile && !userInstruments.includes(name)) {
      try {
        await onAddToProfile(name);
      } catch (err) {
        console.error('Failed to add instrument to profile:', err);
      }
    }
    setNewInstrument('');
    setCustomMode(false);
    setAdding(false);
  };

  const handleRemove = async (name) => {
    const updated = { ...instruments };
    delete updated[name];
    await onUpdate(updated);
  };

  const handleFieldChange = async (name, field, value) => {
    const updated = {
      ...instruments,
      [name]: { ...instruments[name], [field]: value },
    };
    await onUpdate(updated);
  };

  const handleKeysChange = async (name, keysStr) => {
    const keys = keysStr.split(',').map(k => k.trim()).filter(Boolean);
    await handleFieldChange(name, 'keys', keys);
  };

  // Instruments from user profile not yet added to this tune
  const availableInstruments = userInstruments.filter(i => !instruments[i]);

  return (
    <div class="space-y-3">
      {Object.entries(instruments).map(([name, data]) => {
        const isPlaying = data.current_tempo >= data.target_tempo && data.target_tempo > 0;
        const isLearning = !isPlaying && data.target_tempo > 0;
        return (
          <div key={name} class="flex items-center gap-3 text-sm flex-wrap">
            <span class="font-medium text-gray-800 w-24 shrink-0">{name}</span>
            <div class="flex items-center gap-1">
              <input
                type="number"
                value={showTempo(data.current_tempo, tuneType) || ''}
                onChange={e => handleFieldChange(name, 'current_tempo', fromBeats(Number(e.target.value), tuneType, data.target_tempo))}
                disabled={isOffline}
                title={offlineTitle}
                placeholder="BPM"
                class="w-16 px-2 py-1 border border-gray-300 rounded text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <span class="text-gray-400 text-xs">/</span>
              <input
                type="number"
                value={showTempo(data.target_tempo, tuneType) || ''}
                onChange={e => handleFieldChange(name, 'target_tempo', fromBeats(Number(e.target.value), tuneType))}
                disabled={isOffline}
                title={offlineTitle}
                placeholder="Target"
                class="w-16 px-2 py-1 border border-gray-300 rounded text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
            {isPlaying && (
              <span class="text-xs text-brand-700 dark:text-brand-400">playing</span>
            )}
            {isLearning && (
              <button
                onClick={() => handleFieldChange(name, 'current_tempo', data.target_tempo)}
                disabled={isOffline}
                title={offlineTitle}
                class="text-xs text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                mark as playing
              </button>
            )}
            {onPractice && (
              <button
                onClick={() => onPractice(name)}
                class="text-blue-600 hover:text-blue-700 text-xs cursor-pointer"
              >
                practice
              </button>
            )}
            <button
              onClick={() => handleRemove(name)}
              disabled={isOffline}
              title={offlineTitle}
              class="text-gray-400 hover:text-red-500 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              remove
            </button>
          </div>
        );
      })}

      {!adding ? (
        <button
          onClick={() => setAdding(true)}
          disabled={isOffline}
          title={offlineTitle}
          class="text-xs px-2 py-1 rounded border border-dashed border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          + Add instrument
        </button>
      ) : (
        <div class="flex items-center gap-2">
          {availableInstruments.length > 0 ? (
            <select
              value={customMode ? '__custom' : newInstrument}
              onChange={e => {
                if (e.target.value === '__custom') {
                  setCustomMode(true);
                  setNewInstrument('');
                } else {
                  setCustomMode(false);
                  setNewInstrument(e.target.value);
                }
              }}
              class="text-sm border border-gray-300 rounded px-2 py-1"
            >
              <option value="">Select...</option>
              {availableInstruments.map(i => <option key={i} value={i}>{i}</option>)}
              <option value="__custom">Other...</option>
            </select>
          ) : null}
          {(availableInstruments.length === 0 || customMode) && (
            <input
              type="text"
              value={newInstrument}
              onInput={e => setNewInstrument(e.target.value)}
              placeholder="Instrument name..."
              class="text-sm border border-gray-300 rounded px-2 py-1"
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
            />
          )}
          <button onClick={handleAdd} disabled={!newInstrument.trim()} class="text-sm px-3 py-1 bg-brand-600 text-white rounded hover:bg-brand-700 disabled:opacity-50 cursor-pointer">Add</button>
          <button onClick={() => { setAdding(false); setNewInstrument(''); setCustomMode(false); }} class="text-sm text-gray-400 hover:text-gray-600 cursor-pointer">Cancel</button>
        </div>
      )}
    </div>
  );
}

import { useState, useRef, useEffect } from 'preact/hooks';
import { useMetronome } from '../../hooks/use-metronome';
import { claimPlayback, releasePlayback } from '../../lib/exclusive-playback';
import { showTempo, fromBeats, beatOf, beatOfMeter } from '../../lib/tempo-units';
import { getMeter } from '../../lib/abc-utils';

export const TIME_SIGNATURES = ['4/4', '3/4', '2/4', '6/8', '9/8', '12/8'];
// Where the strong click falls: the first beat of every bar (default), of
// every other bar (two-bar phrases), or nowhere. Remembered per device.
export const ACCENTS = [{ id: 'bar', label: 'Every bar' }, { id: '2bars', label: 'Every 2 bars' }, { id: 'off', label: 'Off' }];
const ACCENT_KEY = 'tunebox.metronomeAccent';
function loadAccent() {
  try {
    const a = localStorage.getItem(ACCENT_KEY);
    return ACCENTS.some(x => x.id === a) ? a : 'bar';
  } catch { return 'bar'; }
}
// The tempo control's range, in beats per minute (lib/tempo-units.js).
const MIN_BEATS = 20;
const MAX_BEATS = 150;

export function MetronomeIcon({ class: cls }) {
  return (
    <svg class={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 3h6l3.5 18h-13L9 3z" />
      <path d="M12 16.5 17 7" />
      <circle cx="17.5" cy="6" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * The metronome as a practice sound source: starting it stops the generated
 * backing (and vice versa) through exclusive-playback. `tempo` is the stored
 * quarter-note tempo; it clicks once per beat (lib/tempo-units.js), accenting
 * the first beat of the bar (or of every other bar, or none: the accent
 * setting) — twice a bar for reels and jigs. With the tune's
 * own time signature the beat comes from the tune type, otherwise from the
 * picked signature.
 */
export function useMetronomePlayer(tempo, defaultTimeSignature = '4/4', tuneType) {
  const [timeSignature, setTimeSignature] = useState(defaultTimeSignature);
  useEffect(() => setTimeSignature(defaultTimeSignature), [defaultTimeSignature]);
  const [accent, setAccent] = useState(loadAccent);
  const chooseAccent = (a) => {
    setAccent(a);
    try { localStorage.setItem(ACCENT_KEY, a); } catch { /* private mode */ }
  };
  const beat = tuneType && timeSignature === getMeter(tuneType) ? beatOf(tuneType) : beatOfMeter(timeSignature);
  const accentEvery = accent === 'off' ? 0 : accent === '2bars' ? beat.perBar * 2 : beat.perBar;
  const { playing, start, stop } = useMetronome(tempo / beat.quarters, accentEvery);
  const token = useRef({ stop: () => {} });
  token.current.stop = stop;
  useEffect(() => () => releasePlayback(token.current), []);
  return {
    timeSignature,
    setTimeSignature,
    accent,
    setAccent: chooseAccent,
    playing,
    play: () => { claimPlayback(token.current); start(); },
    stop: () => { stop(); releasePlayback(token.current); },
  };
}

/**
 * Shared practice tempo: readout, steppers and a slider with a target tick.
 * `tempo` is owned by the card; metronome, backing, tune playback and
 * backing-track rate all follow it. `tempo` and `targetTempo` are stored
 * quarter-note tempos; everything shown here is in beats per minute for
 * `tuneType` (lib/tempo-units.js), and picking the target's number reaches it.
 */
export function TempoControl({ tempo, onTempoChange, targetTempo = 0, tuneType }) {
  const beats = showTempo(tempo, tuneType);
  const targetBeats = showTempo(targetTempo, tuneType);
  const max = Math.max(MAX_BEATS, targetBeats + 20);
  const set = (b) => onTempoChange(fromBeats(Math.max(MIN_BEATS, Math.min(max, b)), tuneType, targetTempo));
  const adjust = (delta) => set(beats + delta);
  const atTarget = targetTempo > 0 && tempo >= targetTempo;

  const stepBtnClass = 'h-10 w-10 flex items-center justify-center border border-gray-300 rounded-md text-sm font-mono bg-white hover:bg-gray-100 active:bg-gray-200 cursor-pointer shrink-0';
  const targetPct = targetBeats > 0 ? ((targetBeats - MIN_BEATS) / (max - MIN_BEATS)) * 100 : null;

  return (
    <>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <button onClick={() => adjust(-5)} aria-label="Decrease BPM by 5" class={stepBtnClass}>−5</button>
          <button onClick={() => adjust(-1)} aria-label="Decrease BPM by 1" class={stepBtnClass}>−</button>
        </div>
        <div class="text-center leading-none">
          <span class={`text-3xl font-semibold ${atTarget ? 'text-brand-700 dark:text-brand-400' : 'text-gray-900'}`}>{beats}</span>
          <span class="block text-[11px] text-gray-400 mt-1 uppercase tracking-wide">bpm</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button onClick={() => adjust(1)} aria-label="Increase BPM by 1" class={stepBtnClass}>+</button>
          <button onClick={() => adjust(5)} aria-label="Increase BPM by 5" class={stepBtnClass}>+5</button>
        </div>
      </div>
      <div class="relative">
        {targetPct !== null && (
          <div
            class="absolute -top-0.5 w-0.5 h-2 bg-gray-400 rounded pointer-events-none"
            style={{ left: `${targetPct}%` }}
            title={`Target: ${targetBeats} BPM`}
          />
        )}
        <input
          type="range"
          min={MIN_BEATS}
          max={max}
          value={beats}
          aria-label="Practice tempo"
          onInput={e => set(Number(e.target.value))}
          class="w-full block"
        />
      </div>
    </>
  );
}

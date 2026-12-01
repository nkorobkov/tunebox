// Tempo units. Every tempo the app *stores* — instrument current/target tempo,
// practice_tempo, canonical_tempo, practice_log.tempo_used, attachment bpm — is
// in quarter notes per minute, the unit the players use (`Q:1/4=`, backing
// `wholeSec = 240 / tempo`). People count trad tunes in *beats* instead: a reel
// at "110" means 110 half notes, a jig at "110" 110 dotted quarters. So the UI
// converts at the edge: tempos are shown and typed in beats per minute, and
// stored data is never rewritten (existing progress keeps its meaning).

// quarters: quarter notes per beat; perBar: beats per bar (metronome accents)
const BY_TYPE = {
  reel: { quarters: 2, perBar: 2 },
  hornpipe: { quarters: 2, perBar: 2 },
  barndance: { quarters: 2, perBar: 2 },
  march: { quarters: 2, perBar: 2 },
  'three-two': { quarters: 2, perBar: 3 },
  jig: { quarters: 1.5, perBar: 2 },
  'slip jig': { quarters: 1.5, perBar: 3 },
  slide: { quarters: 1.5, perBar: 4 },
  polka: { quarters: 1, perBar: 2 },
  waltz: { quarters: 1, perBar: 3 },
  mazurka: { quarters: 1, perBar: 3 },
  strathspey: { quarters: 1, perBar: 4 },
};
// Untyped tunes and unknown types keep the stored number as is.
const QUARTER = { quarters: 1, perBar: 4 };

export function beatOf(tuneType) {
  return BY_TYPE[(tuneType || '').toLowerCase()] || QUARTER;
}

// For the metronome's own time-signature picker (tunes without notation, or
// a signature other than the tune's): counted the same way as the table above.
const BY_METER = {
  '4/4': { quarters: 2, perBar: 2 },
  '2/4': { quarters: 1, perBar: 2 },
  '3/4': { quarters: 1, perBar: 3 },
  '6/8': { quarters: 1.5, perBar: 2 },
  '9/8': { quarters: 1.5, perBar: 3 },
  '12/8': { quarters: 1.5, perBar: 4 },
};
export function beatOfMeter(timeSignature) {
  return BY_METER[timeSignature] || QUARTER;
}

/** Stored tempo (quarter notes/min) → beats per minute, unrounded. */
export function toBeats(tempo, tuneType) {
  return tempo / beatOf(tuneType).quarters;
}

/** Stored tempo → the whole number shown to the user (0 stays 0). */
export function showTempo(tempo, tuneType) {
  return tempo > 0 ? Math.round(toBeats(tempo, tuneType)) : 0;
}

/**
 * Beats typed or picked by the user → stored tempo. `target` (stored) snaps:
 * picking the number the target shows as stores at least the target, so a
 * target saved before the change (say 110 for a jig, shown as 73) is still
 * reached when the user plays at "73".
 */
export function fromBeats(beats, tuneType, target = 0) {
  const tempo = beats * beatOf(tuneType).quarters;
  if (target > 0 && beats === showTempo(target, tuneType)) return Math.max(tempo, target);
  return tempo;
}

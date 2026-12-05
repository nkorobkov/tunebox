import { useState, useRef, useCallback, useEffect } from 'preact/hooks';
import { scheduleClick } from '../lib/click';

// Lookahead scheduling constants
const SCHEDULE_AHEAD = 0.1; // seconds to schedule into the future
const LOOKAHEAD_MS = 25;    // how often the scheduler runs (ms)

// `bpm`: clicks per minute; `accentEvery`: the first of every N clicks is
// accented (a bar, or two); 0 = no accent.
export function useMetronome(initialBpm = 120, initialAccentEvery = 4) {
  const [bpm, setBpm] = useState(initialBpm);
  const [playing, setPlaying] = useState(false);
  const audioCtxRef = useRef(null);
  const timerRef = useRef(null);
  const nextNoteTimeRef = useRef(0);
  const beatRef = useRef(0);
  // Refs for current values so the scheduler always sees latest
  const bpmRef = useRef(bpm);
  const accentRef = useRef(initialAccentEvery);

  const getCtx = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtxRef.current;
  };

  const startScheduler = useCallback(() => {
    const ctx = getCtx();
    if (ctx.state === 'suspended') ctx.resume();

    beatRef.current = 0;
    nextNoteTimeRef.current = ctx.currentTime;

    const scheduler = () => {
      const currentBpm = bpmRef.current;
      const every = accentRef.current;
      const secondsPerBeat = 60.0 / currentBpm;

      while (nextNoteTimeRef.current < ctx.currentTime + SCHEDULE_AHEAD) {
        scheduleClick(ctx, nextNoteTimeRef.current, every > 0 && beatRef.current % every === 0);
        beatRef.current += 1;
        nextNoteTimeRef.current += secondsPerBeat;
      }
    };

    scheduler();
    timerRef.current = setInterval(scheduler, LOOKAHEAD_MS);
  }, []);

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setPlaying(false);
  }, []);

  const start = useCallback(() => {
    if (playing) {
      stop();
      return;
    }
    startScheduler();
    setPlaying(true);
  }, [playing, stop, startScheduler]);

  const updateBpm = useCallback((newBpm) => {
    setBpm(newBpm);
    bpmRef.current = newBpm;
  }, []);

  // Sync when props change (e.g. navigating to a new tune)
  useEffect(() => {
    setBpm(initialBpm);
    bpmRef.current = initialBpm;
  }, [initialBpm]);

  useEffect(() => {
    accentRef.current = initialAccentEvery;
  }, [initialAccentEvery]);

  // Cleanup on unmount — stop scheduler and close AudioContext
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  return { bpm, playing, start, stop, updateBpm };
}

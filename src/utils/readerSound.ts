export type FontScaleLevel = 'normal' | 'large' | 'xlarge';

export interface ReaderPreferences {
  fontScale: FontScaleLevel;
  soundMuted: boolean;
}

const PREFS_KEY = 'chitrayan.reader.prefs.v1';

export function loadReaderPrefs(): ReaderPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { fontScale: 'normal', soundMuted: false };
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    const fontScale: FontScaleLevel =
      parsed.fontScale === 'large' || parsed.fontScale === 'xlarge' ? parsed.fontScale : 'normal';
    return {
      fontScale,
      soundMuted: Boolean(parsed.soundMuted),
    };
  } catch {
    return { fontScale: 'normal', soundMuted: false };
  }
}

export function saveReaderPrefs(prefs: ReaderPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage access limitations.
  }
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Plays a gentle synthesized parchment page-turn rustle via Web Audio API.
 * Safe in headless/JSDOM environments where AudioContext is unavailable.
 */
export function playPageTurnSound(soundMuted: boolean): void {
  if (soundMuted) return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    const ctx = sharedAudioCtx;
    const durationSec = 0.095;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.25;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, ctx.currentTime);
    filter.Q.setValueAtTime(0.85, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // Graceful no-op when audio is blocked by autoplay policy or test environment.
  }
}

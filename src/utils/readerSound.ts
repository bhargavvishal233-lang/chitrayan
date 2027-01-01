export type FontScaleLevel = 'normal' | 'large' | 'xlarge';
export type ReaderAnimationMode = 'flip' | 'slide' | 'instant';

export interface ReaderPreferences {
  fontScale: FontScaleLevel;
  soundMuted: boolean;
  animationMode: ReaderAnimationMode;
}

const PREFS_KEY = 'chitrayan.reader.prefs.v2';
const LEGACY_PREFS_KEY = 'chitrayan.reader.prefs.v1';

export function getDefaultAnimationMode(): ReaderAnimationMode {
  if (typeof window === 'undefined') return 'flip';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    return 'instant';
  }
  return window.innerWidth < 900 ? 'slide' : 'flip';
}

export function loadReaderPrefs(): ReaderPreferences {
  const defaultAnim = getDefaultAnimationMode();
  try {
    const raw =
      window.localStorage.getItem(PREFS_KEY) ??
      window.localStorage.getItem(LEGACY_PREFS_KEY);
    if (!raw) {
      return { fontScale: 'normal', soundMuted: true, animationMode: defaultAnim };
    }
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    const fontScale: FontScaleLevel =
      parsed.fontScale === 'large' || parsed.fontScale === 'xlarge' ? parsed.fontScale : 'normal';
    const animationMode: ReaderAnimationMode =
      parsed.animationMode === 'flip' ||
      parsed.animationMode === 'slide' ||
      parsed.animationMode === 'instant'
        ? parsed.animationMode
        : defaultAnim;
    return {
      fontScale,
      soundMuted: parsed.soundMuted === undefined ? true : Boolean(parsed.soundMuted),
      animationMode,
    };
  } catch {
    return { fontScale: 'normal', soundMuted: true, animationMode: defaultAnim };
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
let activeSource: AudioBufferSourceNode | null = null;
let lastPlayedAt = 0;

/**
 * Plays a gentle synthesized parchment page-turn rustle via Web Audio API.
 * Safe in headless/JSDOM environments where AudioContext is unavailable.
 */
export function playPageTurnSound(soundMuted: boolean): void {
  if (soundMuted) return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    const nowMs = performance.now();
    if (nowMs - lastPlayedAt < 65) return;
    lastPlayedAt = nowMs;

    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    if (activeSource) {
      try {
        activeSource.stop();
      } catch {
        // Ignore already-stopped node
      }
      activeSource = null;
    }

    const ctx = sharedAudioCtx;
    const durationSec = 0.088;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.2;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1550, ctx.currentTime);
    filter.Q.setValueAtTime(0.9, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      if (activeSource === src) activeSource = null;
    };
    activeSource = src;
    src.start();
  } catch {
    // Graceful no-op when audio is blocked by autoplay policy or test environment.
  }
}

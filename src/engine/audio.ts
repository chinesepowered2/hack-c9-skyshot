export const MASTER_GAIN = 0.5;
export const ENVELOPE_ATTACK_MS = 4;
export const HIT_BASE_FREQUENCY = 520;
export const HIT_FREQUENCY_STEP = 24;
export const HIT_FREQUENCY_MAX_STREAK = 12;
export const HIT_DURATION_MS = 140;
export const MISS_DURATION_MS = 160;
export const CHIRP_NOTE_DURATION_MS = 90;
export const END_CHORD_DURATION_MS = 420;
export const HOLD_FREQUENCY = 880;
export const HOLD_GAIN = 0.12;
export const HOLD_ATTACK_SECONDS = 0.04;
export const HOLD_RELEASE_SECONDS = 0.08;
const CURVE_STEPS = 32;
const MAX_VOICES = 16;

export interface EnvelopeShape {
  readonly attackMs: number;
  readonly decayMs: number;
  readonly peak: number;
}

export interface ToneSpec {
  readonly frequencyStart: number;
  readonly frequencyEnd: number;
  readonly durationMs: number;
  readonly gain: number;
  readonly wave: OscillatorType;
  readonly delayMs: number;
}

export function envelopeValueAt(elapsedMs: number, shape: EnvelopeShape): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return 0;
  }
  const totalMs = shape.attackMs + shape.decayMs;
  if (elapsedMs >= totalMs) {
    return 0;
  }
  if (elapsedMs < shape.attackMs) {
    return shape.attackMs <= 0 ? shape.peak : shape.peak * (elapsedMs / shape.attackMs);
  }
  const decayElapsed = elapsedMs - shape.attackMs;
  const decayProgress = shape.decayMs <= 0 ? 1 : decayElapsed / shape.decayMs;
  const remaining = Math.max(0, 1 - decayProgress);
  return shape.peak * remaining * remaining;
}

export function envelopeShapeFor(durationMs: number, peak: number): EnvelopeShape {
  const attackMs = Math.min(ENVELOPE_ATTACK_MS, Math.max(0, durationMs * 0.25));
  return {
    attackMs,
    decayMs: Math.max(0, durationMs - attackMs),
    peak,
  };
}

export function hitTone(streak: number): ToneSpec {
  const safeStreak = Number.isFinite(streak) ? Math.max(0, Math.min(HIT_FREQUENCY_MAX_STREAK, Math.floor(streak))) : 0;
  const frequency = HIT_BASE_FREQUENCY + safeStreak * HIT_FREQUENCY_STEP;
  return {
    frequencyStart: frequency,
    frequencyEnd: frequency * 1.06,
    durationMs: HIT_DURATION_MS,
    gain: 0.34,
    wave: 'triangle',
    delayMs: 0,
  };
}

export function missTone(): ToneSpec {
  return {
    frequencyStart: 130,
    frequencyEnd: 72,
    durationMs: MISS_DURATION_MS,
    gain: 0.3,
    wave: 'sine',
    delayMs: 0,
  };
}

const MILESTONE_TONES: readonly ToneSpec[] = [
  {
    frequencyStart: 620,
    frequencyEnd: 660,
    durationMs: CHIRP_NOTE_DURATION_MS,
    gain: 0.26,
    wave: 'triangle',
    delayMs: 0,
  },
  {
    frequencyStart: 830,
    frequencyEnd: 880,
    durationMs: CHIRP_NOTE_DURATION_MS + 20,
    gain: 0.26,
    wave: 'triangle',
    delayMs: 70,
  },
];

const END_CHORD_TONES: readonly ToneSpec[] = [
  {
    frequencyStart: 392,
    frequencyEnd: 392,
    durationMs: END_CHORD_DURATION_MS,
    gain: 0.16,
    wave: 'sine',
    delayMs: 0
  },
  {
    frequencyStart: 493.88,
    frequencyEnd: 493.88,
    durationMs: END_CHORD_DURATION_MS,
    gain: 0.16,
    wave: 'sine',
    delayMs: 30
  },
  {
    frequencyStart: 587.33,
    frequencyEnd: 587.33,
    durationMs: END_CHORD_DURATION_MS,
    gain: 0.16,
    wave: 'sine',
    delayMs: 60
  },
  {
    frequencyStart: 783.99,
    frequencyEnd: 783.99,
    durationMs: END_CHORD_DURATION_MS,
    gain: 0.16,
    wave: 'sine',
    delayMs: 90
  },
];

export function milestoneTones(): readonly ToneSpec[] {
  return MILESTONE_TONES;
}

export function endChordTones(): readonly ToneSpec[] {
  return END_CHORD_TONES;
}

export const RANK_FANFARE_DURATION_MS = 620;

const RANK_FANFARE_TONES: readonly ToneSpec[] = [
  {
    frequencyStart: 523.25,
    frequencyEnd: 523.25,
    durationMs: 170,
    gain: 0.15,
    wave: 'triangle',
    delayMs: 0,
  },
  {
    frequencyStart: 659.25,
    frequencyEnd: 659.25,
    durationMs: 170,
    gain: 0.15,
    wave: 'triangle',
    delayMs: 110,
  },
  {
    frequencyStart: 783.99,
    frequencyEnd: 783.99,
    durationMs: 190,
    gain: 0.16,
    wave: 'triangle',
    delayMs: 220,
  },
  {
    frequencyStart: 1046.5,
    frequencyEnd: 1046.5,
    durationMs: 380,
    gain: 0.17,
    wave: 'sine',
    delayMs: 340,
  },
];

export function rankFanfareTones(): readonly ToneSpec[] {
  return RANK_FANFARE_TONES;
}

interface Voice {
  readonly gain: GainNode;
  readonly curve: Float32Array;
  osc: OscillatorNode | null;
  busy: boolean;
}

export interface AudioEngine {
  unlock(): void;
  isUnlocked(): boolean;
  hit(streak: number): void;
  miss(): void;
  milestone(): void;
  drillEnd(): void;
  rankFanfare(): void;
  startHold(): void;
  stopHold(): void;
  setMuted(muted: boolean): void;
  mute(): void;
  unmute(): void;
  isMuted(): boolean;
  stopAll(): void;
  dispose(): void;
}

export function createAudioEngine(): AudioEngine {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let voices: Voice[] = [];
  let voiceCursor = 0;
  let holdOsc: OscillatorNode | null = null;
  let holdGain: GainNode | null = null;
  let muted = false;

  const unlock = (): void => {
    if (context !== null) {
      if (context.state === 'suspended') {
        void context.resume().catch(() => undefined);
      }
      return;
    }
    if (typeof AudioContext === 'undefined') {
      return;
    }
    try {
      const created = new AudioContext();
      const masterGain = created.createGain();
      masterGain.gain.value = muted ? 0 : MASTER_GAIN;
      masterGain.connect(created.destination);
      const pool: Voice[] = [];
      for (let i = 0; i < MAX_VOICES; i += 1) {
        const voiceGain = created.createGain();
        voiceGain.gain.value = 0;
        voiceGain.connect(masterGain);
        pool.push({
          gain: voiceGain,
          curve: new Float32Array(CURVE_STEPS),
          osc: null,
          busy: false,
        });
      }
      context = created;
      master = masterGain;
      voices = pool;
      if (created.state === 'suspended') {
        void created.resume().catch(() => undefined);
      }
    } catch {
      context = null;
      master = null;
      voices = [];
    }
  };

  const acquireVoice = (): Voice | null => {
    if (voices.length === 0) {
      return null;
    }
    for (let i = 0; i < voices.length; i += 1) {
      const index = (voiceCursor + i) % voices.length;
      const voice = voices[index];
      if (voice !== undefined && !voice.busy) {
        voiceCursor = (index + 1) % voices.length;
        return voice;
      }
    }
    return null;
  };

  const playTone = (spec: ToneSpec): void => {
    if (muted || context === null || master === null) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
    const voice = acquireVoice();
    if (voice === null) {
      return;
    }
    const startTime = context.currentTime + spec.delayMs / 1000;
    const durationSec = spec.durationMs / 1000;
    const osc = context.createOscillator();
    osc.type = spec.wave;
    osc.frequency.setValueAtTime(Math.max(1, spec.frequencyStart), startTime);
    if (spec.frequencyEnd !== spec.frequencyStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.frequencyEnd), startTime + durationSec);
    }
    const shape = envelopeShapeFor(spec.durationMs, spec.gain);
    for (let i = 0; i < CURVE_STEPS; i += 1) {
      const elapsedMs = (i / (CURVE_STEPS - 1)) * spec.durationMs;
      voice.curve[i] = envelopeValueAt(elapsedMs, shape);
    }
    voice.gain.gain.cancelScheduledValues(startTime);
    voice.gain.gain.setValueCurveAtTime(voice.curve, startTime, durationSec);
    osc.connect(voice.gain);
    voice.osc = osc;
    voice.busy = true;
    osc.onended = (): void => {
      osc.disconnect();
      if (voice.osc === osc) {
        voice.osc = null;
        voice.busy = false;
      }
    };
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  };

  const stopHold = (): void => {
    const osc = holdOsc;
    const gain = holdGain;
    holdOsc = null;
    holdGain = null;
    if (osc === null || gain === null || context === null) {
      return;
    }
    const now = context.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + HOLD_RELEASE_SECONDS);
      osc.stop(now + HOLD_RELEASE_SECONDS + 0.02);
      osc.onended = (): void => {
        osc.disconnect();
        gain.disconnect();
      };
    } catch {
      osc.disconnect();
      gain.disconnect();
    }
  };

  const startHold = (): void => {
    if (muted || context === null || master === null || holdOsc !== null) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
    try {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = HOLD_FREQUENCY;
      const gain = context.createGain();
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(HOLD_GAIN, now + HOLD_ATTACK_SECONDS);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      holdOsc = osc;
      holdGain = gain;
    } catch {
      holdOsc = null;
      holdGain = null;
    }
  };

  const stopAll = (): void => {
    stopHold();
    if (context === null) {
      return;
    }
    const now = context.currentTime;
    for (const voice of voices) {
      const osc = voice.osc;
      voice.osc = null;
      voice.busy = false;
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(0, now);
        if (osc !== null) {
          osc.stop();
          osc.disconnect();
        }
      } catch {
        // Voice already stopped by its own schedule.
      }
    }
    voiceCursor = 0;
  };

  const setMuted = (nextMuted: boolean): void => {
    muted = nextMuted;
    if (muted) {
      stopAll();
    }
    if (context !== null && master !== null) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, context.currentTime);
    }
  };

  return {
    unlock,
    isUnlocked: () => context !== null,
    hit(streak) {
      playTone(hitTone(streak));
    },
    miss() {
      playTone(missTone());
    },
    milestone() {
      for (const tone of MILESTONE_TONES) {
        playTone(tone);
      }
    },
    drillEnd() {
      for (const tone of END_CHORD_TONES) {
        playTone(tone);
      }
    },
    rankFanfare() {
      for (const tone of RANK_FANFARE_TONES) {
        playTone(tone);
      }
    },
    startHold,
    stopHold,
    setMuted,
    mute() {
      setMuted(true);
    },
    unmute() {
      setMuted(false);
    },
    isMuted: () => muted,
    stopAll,
    dispose() {
      stopAll();
      if (context !== null) {
        const closing = context;
        context = null;
        master = null;
        voices = [];
        void closing.close().catch(() => undefined);
      }
    },
  };
}

// LCARS audio feedback, synthesized with the Web Audio API.
//
// The key tones used to be MP3 files copied from TheLCARS.com and bundled
// under public/assets/aistudio/. Those third-party files were removed for
// licensing cleanliness (Dec 2026); the tones are now generated in code —
// short sine blips in the LCARS register, no audio assets shipped.

export type LcarsTone = 'beep1' | 'beep2' | 'beep3' | 'beep4' | 'picard-key' | 'beep' | 'confirm' | 'drop' | 'alert' | 'tick';

interface ToneSpec {
  /** Oscillator frequency in Hz. */
  frequency: number;
  /** Total duration in seconds, including the decay envelope. */
  duration: number;
  /** Optional second blip (frequency, offset in seconds) for two-part tones. */
  second?: { frequency: number; offset: number };
}

const TONES: Record<LcarsTone, ToneSpec> = {
  beep1: { frequency: 1568, duration: 0.09 },
  tick: { frequency: 1568, duration: 0.05 },
  beep2: { frequency: 1245, duration: 0.11 },
  beep: { frequency: 1245, duration: 0.11 },
  beep3: { frequency: 880, duration: 0.13 },
  drop: { frequency: 880, duration: 0.13, second: { frequency: 659, offset: 0.07 } },
  beep4: { frequency: 1047, duration: 0.14 },
  confirm: { frequency: 1047, duration: 0.14, second: { frequency: 1568, offset: 0.08 } },
  alert: { frequency: 740, duration: 0.22, second: { frequency: 740, offset: 0.16 } },
  // The Picard key-press: a quick double blip.
  'picard-key': { frequency: 1319, duration: 0.16, second: { frequency: 1760, offset: 0.06 } },
};

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

function blip(ctx: AudioContext, frequency: number, startAt: number, duration: number): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  // Fast attack, exponential decay — a key-press chirp, not a held note.
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(0.18, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

export function playLcarsTone(tone: LcarsTone, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Browsers suspend the context until a user gesture; tones are only
    // triggered from clicks/keys, so resuming here is safe.
    if (ctx.state === 'suspended') void ctx.resume();
    const spec = TONES[tone];
    const now = ctx.currentTime;
    blip(ctx, spec.frequency, now, spec.duration);
    if (spec.second) {
      blip(ctx, spec.second.frequency, now + spec.second.offset, spec.duration);
    }
  } catch {
    // Ignore autoplay restrictions before first gesture
  }
}

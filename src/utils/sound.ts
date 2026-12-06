// Authentic LCARS audio playback using uploaded MP3 assets with Web Audio fallback

import { assetUrl } from './assets';

export type LcarsTone = 'beep1' | 'beep2' | 'beep3' | 'beep4' | 'picard-key' | 'beep' | 'confirm' | 'drop' | 'alert' | 'tick';

const SOUND_URLS: Record<'beep1' | 'beep2' | 'beep3' | 'beep4' | 'picard-key', string> = {
  beep1: assetUrl('/assets/aistudio/beep1_ea4ec333.mp3'),
  beep2: assetUrl('/assets/aistudio/beep2_5bec9eb7.mp3'),
  beep3: assetUrl('/assets/aistudio/beep3_7f911442.mp3'),
  beep4: assetUrl('/assets/aistudio/beep4_9a8c59dd.mp3'),
  'picard-key': assetUrl('/assets/aistudio/picard-key_8b6941b7.mp3'),
};

const audioPool: Partial<Record<keyof typeof SOUND_URLS, HTMLAudioElement>> = {};

function resolveAssetKey(tone: LcarsTone): keyof typeof SOUND_URLS {
  switch (tone) {
    case 'beep1':
    case 'tick':
      return 'beep1';
    case 'beep2':
    case 'beep':
      return 'beep2';
    case 'beep3':
    case 'drop':
      return 'beep3';
    case 'beep4':
    case 'confirm':
    case 'alert':
      return 'beep4';
    case 'picard-key':
      return 'picard-key';
  }
}

export function playLcarsTone(tone: LcarsTone, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;

  const key = resolveAssetKey(tone);
  try {
    let audio = audioPool[key];
    if (!audio) {
      audio = new Audio(SOUND_URLS[key]);
      audio.preload = 'auto';
      audioPool[key] = audio;
    }
    audio.volume = 0.55;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  } catch {
    // Ignore autoplay restrictions before first gesture
  }
}

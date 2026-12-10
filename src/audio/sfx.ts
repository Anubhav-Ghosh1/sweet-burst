import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

import { useGameStore } from '@/store/useGameStore';

export type SfxName = 'match' | 'special' | 'combo' | 'win' | 'lose' | 'swap' | 'invalid' | 'tap' | 'coin';

const SOURCES: Record<SfxName, number> = {
  match: require('../../assets/sfx/match.wav'),
  special: require('../../assets/sfx/special.wav'),
  combo: require('../../assets/sfx/combo.wav'),
  win: require('../../assets/sfx/win.wav'),
  lose: require('../../assets/sfx/lose.wav'),
  swap: require('../../assets/sfx/swap.wav'),
  invalid: require('../../assets/sfx/invalid.wav'),
  tap: require('../../assets/sfx/tap.wav'),
  coin: require('../../assets/sfx/coin.wav'),
};
const MUSIC_SOURCE: number = require('../../assets/sfx/music.wav');

const players: Partial<Record<SfxName, AudioPlayer>> = {};
let music: AudioPlayer | null = null;
let modeSet = false;

function ensureMode() {
  if (modeSet) return;
  modeSet = true;
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
}

function getPlayer(name: SfxName): AudioPlayer | null {
  try {
    let p = players[name];
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      p.volume = name === 'tap' ? 0.5 : 0.8;
      players[name] = p;
    }
    return p;
  } catch {
    return null;
  }
}

/** Fire-and-forget sound effect. Respects settings.sound; never throws. */
export function playSfx(name: SfxName): void {
  try {
    if (!useGameStore.getState().settings.sound) return;
    ensureMode();
    const p = getPlayer(name);
    if (!p) return;
    p.seekTo(0)
      .catch(() => {})
      .finally(() => {
        try {
          p.play();
        } catch {}
      });
  } catch {}
}

/** Preload all effect players (optional, call once at startup). */
export function preloadSfx(): void {
  (Object.keys(SOURCES) as SfxName[]).forEach((n) => getPlayer(n));
}

/** Start/stop the looping background track. */
export function setMusicEnabled(enabled: boolean): void {
  try {
    if (enabled) {
      ensureMode();
      if (!music) {
        music = createAudioPlayer(MUSIC_SOURCE);
        music.loop = true;
        music.volume = 0.35;
      }
      music.play();
    } else if (music) {
      music.pause();
    }
  } catch {}
}

/** Starts music if settings allow. */
export function startMusic(): void {
  setMusicEnabled(useGameStore.getState().settings.music);
}

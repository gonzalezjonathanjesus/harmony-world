// Ajustes del usuario guardados en el dispositivo.

import { useSyncExternalStore } from 'react';
import type { Notation } from './audio/music';

export type InputMode = 'headphones' | 'speaker';

export interface Settings {
  inputMode: InputMode;
  tunerMode: 'guided' | 'free';
  notation: Notation;
  /** Tónica del dron (0 = Do … 11 = Si). */
  tonic: number;
  droneVolume: number;
  /** Rango vocal cómodo en notas MIDI. */
  range: { low: number; high: number } | null;
  bestMatch: number;
}

const KEY = 'harmony-world:settings:v1';
const defaults: Settings = { inputMode: 'headphones', tunerMode: 'guided', notation: 'latin', tonic: 0, droneVolume: 0.8, range: null, bestMatch: 0 };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

let state = load();
const subs = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* sin almacenamiento: seguimos en memoria */
  }
  subs.forEach((s) => s());
}

export function getSettings() {
  return state;
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
}

/** Rango por defecto si todavía no se calibró: Do3–Do5. */
export function effectiveRange(s: Settings) {
  return s.range ?? { low: 48, high: 72 };
}

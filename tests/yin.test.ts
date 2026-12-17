import { describe, it, expect } from 'vitest';
import { yin } from '../src/audio/yin';
import { freqToMidi, degree, nearest } from '../src/audio/music';
import { octaveFold } from '../src/components/PitchTrace';
import { scoreRound } from '../src/screens/MatchNote';

const RATE = 24000;
function voice(f: number, n = 1024, noise = 0) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    // Señal tipo voz: fundamental + armónicos decrecientes + ruido
    x[i] = 0.5 * Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * 2 * f * t + 0.4)
      + 0.2 * Math.sin(2 * Math.PI * 3 * f * t + 1.1) + 0.1 * Math.sin(2 * Math.PI * 4 * f * t)
      + noise * (Math.random() * 2 - 1);
  }
  return x;
}

describe('yin', () => {
  for (const f of [82.4, 110, 146.8, 196, 261.6, 349.2, 440, 587.3, 880]) {
    it(`detecta ${f} Hz con error < 5 cents`, () => {
      const r = yin(voice(f, 1024, 0.05), RATE, 65, 1100);
      const cents = Math.abs(freqToMidi(r.freq) - freqToMidi(f)) * 100;
      expect(cents).toBeLessThan(5);
      expect(r.clarity).toBeGreaterThan(0.8);
    });
  }
  it('devuelve 0 con ruido', () => {
    const x = new Float32Array(1024).map(() => Math.random() * 2 - 1);
    expect(yin(x, RATE, 65, 1100).freq).toBe(0);
  });
  it('no salta de octava con fundamental débil', () => {
    const f = 220, x = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const t = i / RATE; x[i] = 0.15 * Math.sin(2*Math.PI*f*t) + 0.5 * Math.sin(2*Math.PI*2*f*t) + 0.3 * Math.sin(2*Math.PI*3*f*t); }
    const r = yin(x, RATE, 65, 1100);
    expect(Math.abs(freqToMidi(r.freq) - freqToMidi(f))).toBeLessThan(0.1);
  });
});

describe('music', () => {
  it('grados', () => {
    expect(degree(64, 0)).toBe('3');
    expect(degree(70, 0)).toBe('b7');
    expect(degree(69, 7)).toBe('2');
  });
  it('nearest', () => {
    const n = nearest(445);
    expect(n.midi).toBe(69);
    expect(Math.round(n.cents)).toBe(20);
  });
  it('octaveFold', () => {
    expect(octaveFold(1210)).toBe(10);
    expect(octaveFold(-1195)).toBe(5);
  });
  it('puntaje', () => {
    expect(scoreRound(5, 800)).toBe(90);
    expect(scoreRound(40, 6000)).toBe(10);
  });
});

import { degreeMidi } from '../src/components/GuidedPanel';
describe('modo guiado', () => {
  it('ubica los grados dentro del rango', () => {
    for (const tonic of [0, 5, 9, 11]) for (const step of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const m = degreeMidi(step, tonic, 48, 72);
      expect(m).toBeGreaterThanOrEqual(48);
      expect(m).toBeLessThanOrEqual(72);
    }
  });
  it('el 8 es una octava sobre el 1', () => {
    expect(degreeMidi(8, 0, 48, 72) - degreeMidi(1, 0, 48, 72)).toBe(12);
  });
});

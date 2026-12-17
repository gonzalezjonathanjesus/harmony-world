// Utilidades de teoría musical: conversión frecuencia ↔ nota, nombres y grados.

export const A4 = 440;

export type Notation = 'latin' | 'letters';

const LATIN = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

/** Grados de la escala mayor en semitonos desde la tónica. */
export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

export function freqToMidi(f: number): number {
  return 69 + 12 * Math.log2(f / A4);
}

export function midiToFreq(m: number): number {
  return A4 * Math.pow(2, (m - 69) / 12);
}

/** Nota MIDI más cercana y desvío en cents (−50..+50). */
export function nearest(f: number): { midi: number; cents: number } {
  const m = freqToMidi(f);
  const midi = Math.round(m);
  return { midi, cents: (m - midi) * 100 };
}

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function noteName(midi: number, notation: Notation, withOctave = false): string {
  const pc = pitchClass(midi);
  const name = (notation === 'latin' ? LATIN : LETTERS)[pc];
  return withOctave ? `${name}${Math.floor(midi / 12) - 1}` : name;
}

export function keyName(pc: number, notation: Notation): string {
  return (notation === 'latin' ? LATIN : LETTERS)[pitchClass(pc)];
}

/** Grado de una nota respecto de la tónica (pc 0–11): "1", "b3", "5"… */
export function degree(midi: number, tonicPc: number): string {
  return DEGREES[pitchClass(midi - tonicPc)];
}

export function isInMajorScale(midi: number, tonicPc: number): boolean {
  return MAJOR_SCALE.includes(pitchClass(midi - tonicPc));
}

/** Diferencia en cents entre una frecuencia y una nota MIDI objetivo. */
export function centsFrom(f: number, targetMidi: number): number {
  return (freqToMidi(f) - targetMidi) * 100;
}

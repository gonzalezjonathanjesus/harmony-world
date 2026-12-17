// AudioWorklet: corre en el hilo de audio, fuera de la interfaz.
// Baja la frecuencia de muestreo a ~24 kHz, guarda una ventana de 1024 muestras
// y cada 256 muestras (~11 ms) calcula la nota con YIN.

import { yin, createYinBuffers } from './yin';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const WINDOW = 1024;
const HOP = 256;
const MIN_F = 65; // ~Do2
const MAX_F = 1100; // ~Do#6

class PitchProcessor extends AudioWorkletProcessor {
  private factor = Math.max(1, Math.round(sampleRate / 24000));
  private rate = sampleRate / this.factor;
  private ring = new Float32Array(WINDOW);
  private frame = new Float32Array(WINDOW);
  private write = 0;
  private sinceLast = 0;
  private acc = 0;
  private accN = 0;
  private buffers = createYinBuffers(Math.floor(this.rate / MIN_F) + 1);
  private gate = 0.008;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent) => {
      if (typeof e.data?.gate === 'number') this.gate = e.data.gate;
    };
  }

  process(inputs: Float32Array[][]): boolean {
    const ch = inputs[0]?.[0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i];
      if (++this.accN < this.factor) continue;
      this.ring[this.write] = this.acc / this.factor;
      this.write = (this.write + 1) % WINDOW;
      this.acc = 0;
      this.accN = 0;
      if (++this.sinceLast >= HOP) {
        this.sinceLast = 0;
        this.analyze();
      }
    }
    return true;
  }

  private analyze() {
    let sumSq = 0;
    for (let i = 0; i < WINDOW; i++) {
      const v = this.ring[(this.write + i) % WINDOW];
      this.frame[i] = v;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / WINDOW);
    if (rms < this.gate) {
      this.port.postMessage({ freq: 0, clarity: 0, rms });
      return;
    }
    const r = yin(this.frame, this.rate, MIN_F, MAX_F, 0.15, this.buffers);
    this.port.postMessage({ freq: r.freq, clarity: r.clarity, rms });
  }
}

registerProcessor('pitch-processor', PitchProcessor);

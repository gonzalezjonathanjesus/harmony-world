// Motor de audio: micrófono + detector de afinación + sintetizador (dron y notas guía).

import workletUrl from './pitch.worklet.ts?worker&url';
import { midiToFreq } from './music';
import { getSettings, type InputMode } from '../store';

export interface PitchFrame {
  /** Frecuencia suavizada en Hz (0 = silencio o sin nota clara). */
  freq: number;
  clarity: number;
  /** Nivel de entrada 0..1 aproximado. */
  level: number;
  time: number;
}

type Listener = (f: PitchFrame) => void;

class AudioEngine {
  ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private listeners = new Set<Listener>();
  private recent: number[] = [];
  private silentFrames = 0;
  private master: GainNode | null = null;
  private drone: { stop: () => void; gain: GainNode } | null = null;
  private droneVolume = 0.8;
  private source: MediaStreamAudioSourceNode | null = null;
  private inputMode: InputMode = 'headphones';
  private droneArgs: [number, number] | null = null;
  ready = false;

  /** Debe llamarse desde un toque/clic del usuario (requisito de los navegadores). */
  async start(): Promise<void> {
    if (this.ready) {
      await this.ctx?.resume();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador no permite usar el micrófono. Abrí la app con https o desde localhost.');
    }
    const settings = getSettings();
    this.droneVolume = settings.droneVolume;
    this.inputMode = settings.inputMode;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    await ctx.audioWorklet.addModule(workletUrl);
    this.node = new AudioWorkletNode(ctx, 'pitch-processor', { numberOfInputs: 1, numberOfOutputs: 0 });
    this.node.port.onmessage = (e) => this.handle(e.data);
    await this.openMic();
    await ctx.resume();
    this.ready = true;
  }

  /**
   * Auriculares: señal cruda del micrófono (más precisa).
   * Parlante: cancelación de eco del sistema, para que el dron y las notas guía
   * que salen del parlante no se mezclen con tu voz.
   */
  private async openMic() {
    if (!this.ctx || !this.node) return;
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    const speaker = this.inputMode === 'speaker';
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: speaker, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.source.connect(this.node);
    // Con parlante sube un poco el umbral de silencio para ignorar restos del dron.
    this.node.port.postMessage({ gate: speaker ? 0.012 : 0.008 });
  }

  async setInputMode(mode: InputMode) {
    this.inputMode = mode;
    if (!this.ready) return;
    await this.openMic();
    if (this.drone && this.droneArgs) this.startDrone(...this.droneArgs);
  }

  private handle(d: { freq: number; clarity: number; rms: number }) {
    let freq = 0;
    if (d.freq > 0 && d.clarity > 0.8) {
      this.silentFrames = 0;
      this.recent.push(d.freq);
      if (this.recent.length > 5) this.recent.shift();
      const sorted = [...this.recent].sort((a, b) => a - b);
      freq = sorted[Math.floor(sorted.length / 2)];
    } else if (++this.silentFrames > 3) {
      this.recent = [];
    } else if (this.recent.length) {
      freq = this.recent[this.recent.length - 1];
    }
    const frame: PitchFrame = {
      freq,
      clarity: d.clarity,
      level: Math.min(1, d.rms * 8),
      time: performance.now(),
    };
    this.listeners.forEach((l) => l(frame));
  }

  onPitch(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  // ---------- Sintetizador ----------

  /** Dron cálido con la tónica y la quinta, como referencia de tonalidad. */
  startDrone(tonicPc: number, octave = 3) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.stopDrone();
    this.droneArgs = [tonicPc, octave];
    const speaker = this.inputMode === 'speaker';
    const root = 12 * (octave + 1) + tonicPc;
    const level = (speaker ? 0.45 : 0.28) * this.droneVolume;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 1.2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = speaker ? 2200 : 1400;
    filter.Q.value = 0.7;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.15;
    lfoGain.gain.value = 250;
    lfo.connect(lfoGain).connect(filter.frequency);
    filter.connect(gain).connect(this.master);

    const oscs: OscillatorNode[] = [lfo];
    // Los parlantes de celular casi no reproducen graves: en ese modo no hay sub-octava
    // y se suma la octava de arriba para que el dron se escuche.
    const voices: [number, number][] = speaker
      ? [[root, 1], [root + 7, 0.5], [root + 12, 0.7]]
      : [[root, 1], [root + 7, 0.5], [root + 12, 0.35], [root - 12, 0.5]];
    for (const [m, amp] of voices) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToFreq(m);
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.value = amp * 0.25;
        o.connect(g).connect(filter);
        oscs.push(o);
      }
    }
    oscs.forEach((o) => o.start());
    this.drone = {
      gain,
      stop: () => {
        const t = ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(0, t + 0.4);
        oscs.forEach((o) => o.stop(t + 0.45));
      },
    };
  }

  stopDrone() {
    this.drone?.stop();
    this.drone = null;
  }

  get droneOn() {
    return this.drone !== null;
  }

  setDroneVolume(v: number) {
    this.droneVolume = v;
    if (this.drone && this.ctx) {
      const base = this.inputMode === 'speaker' ? 0.45 : 0.28;
      this.drone.gain.gain.setTargetAtTime(base * v, this.ctx.currentTime, 0.1);
    }
  }

  /** Nota guía con timbre suave tipo piano eléctrico. */
  playNote(midi: number, duration = 1.4, volume = 0.8) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + 0.02;
    const f = midiToFreq(midi);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(volume * 0.35, t + 0.015);
    out.gain.exponentialRampToValueAtTime(volume * 0.18, t + 0.3);
    out.gain.setValueAtTime(volume * 0.18, t + duration - 0.25);
    out.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    out.connect(this.master);
    const partials: [number, number, OscillatorType][] = [
      [1, 1, 'sine'],
      [2, 0.35, 'sine'],
      [3, 0.12, 'triangle'],
    ];
    for (const [mult, amp, type] of partials) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + duration + 0.05);
    }
  }
}

export const engine = new AudioEngine();

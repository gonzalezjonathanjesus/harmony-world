// Detector de frecuencia fundamental YIN (de Cheveigné y Kawahara, 2002).
// Función pura, sin dependencias: la usan el AudioWorklet y los tests.

export interface YinResult {
  /** Frecuencia en Hz, o 0 si no hay nota clara. */
  freq: number;
  /** 0..1: qué tan periódica es la señal (1 = muy clara). */
  clarity: number;
}

export interface YinBuffers {
  diff: Float32Array;
}

export function createYinBuffers(maxTau: number): YinBuffers {
  return { diff: new Float32Array(maxTau + 1) };
}

/**
 * @param x       ventana de audio
 * @param rate    frecuencia de muestreo de x
 * @param minFreq frecuencia mínima a buscar
 * @param maxFreq frecuencia máxima a buscar
 * @param threshold umbral YIN (0.1–0.2 típico)
 */
export function yin(
  x: Float32Array,
  rate: number,
  minFreq: number,
  maxFreq: number,
  threshold = 0.15,
  buffers?: YinBuffers,
): YinResult {
  const maxTau = Math.min(Math.floor(rate / minFreq), Math.floor(x.length / 2));
  const minTau = Math.max(2, Math.floor(rate / maxFreq));
  const w = x.length - maxTau;
  const d = buffers && buffers.diff.length > maxTau ? buffers.diff : new Float32Array(maxTau + 1);

  // 1) Función diferencia
  d[0] = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < w; i++) {
      const delta = x[i] - x[i + tau];
      sum += delta * delta;
    }
    d[tau] = sum;
  }

  // 2) Diferencia normalizada acumulada (CMNDF)
  let running = 0;
  d[0] = 1;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau];
    d[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }

  // 3) Primer mínimo bajo el umbral
  let best = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (d[tau] < threshold) {
      while (tau + 1 <= maxTau && d[tau + 1] < d[tau]) tau++;
      best = tau;
      break;
    }
  }
  if (best === -1) return { freq: 0, clarity: 0 };

  // 4) Interpolación parabólica para precisión sub-muestra
  let refined = best;
  if (best > 1 && best < maxTau) {
    const a = d[best - 1], b = d[best], c = d[best + 1];
    const denom = a + c - 2 * b;
    if (denom !== 0) refined = best + (a - c) / (2 * denom);
  }

  return { freq: rate / refined, clarity: Math.max(0, Math.min(1, 1 - d[best])) };
}

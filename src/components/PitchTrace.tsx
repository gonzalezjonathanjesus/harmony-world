// Gráfico en vivo: carriles de notas (estilo piano roll) y la línea de tu voz.
// Dibuja en canvas a 60 fps sin pasar por el render de React.

import { useEffect, useRef } from 'react';
import { engine } from '../audio/engine';
import { freqToMidi, degree, noteName, isInMajorScale, pitchClass, type Notation } from '../audio/music';

interface Props {
  low: number;
  high: number;
  tonic: number;
  notation: Notation;
  /** Nota objetivo (MIDI) para resaltar su carril. */
  target?: number | null;
  /** Segundos visibles en pantalla. */
  seconds?: number;
  height?: number;
}

interface Point {
  t: number;
  m: number | null;
}

export function PitchTrace({ low, high, tonic, notation, target = null, seconds = 6, height = 320 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pts = useRef<Point[]>([]);
  const props = useRef({ low, high, tonic, notation, target, seconds });
  props.current = { low, high, tonic, notation, target, seconds };

  useEffect(() => {
    const off = engine.onPitch((f) => {
      pts.current.push({ t: f.time, m: f.freq > 0 ? freqToMidi(f.freq) : null });
      const cutoff = f.time - 12000;
      while (pts.current.length && pts.current[0].t < cutoff) pts.current.shift();
    });
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = canvasRef.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      render(g, w, h, pts.current, props.current);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      off();
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={canvasRef} className="trace" style={{ height }} aria-label="Gráfico de afinación en vivo" />;
}

const LABEL_W = 64;

function render(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  pts: Point[],
  p: { low: number; high: number; tonic: number; notation: Notation; target: number | null; seconds: number },
) {
  const lo = p.low - 1.5;
  const hi = p.high + 1.5;
  const y = (m: number) => h - ((m - lo) / (hi - lo)) * h;
  const rowH = h / (hi - lo);
  const css = getComputedStyle(g.canvas);
  const ink = css.getPropertyValue('--ink').trim() || '#fff';
  const accent = css.getPropertyValue('--accent').trim() || '#ff4d8d';
  const good = css.getPropertyValue('--good').trim() || '#5ee6ff';

  g.clearRect(0, 0, w, h);
  g.font = `${Math.min(13, Math.max(10, rowH * 0.6))}px Inter, system-ui, sans-serif`;
  g.textBaseline = 'middle';

  // Carriles
  for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) {
    const inScale = isInMajorScale(m, p.tonic);
    const isTonic = pitchClass(m - p.tonic) === 0;
    const yy = y(m);
    if (m === p.target) {
      g.fillStyle = accent;
      g.globalAlpha = 0.22;
      g.fillRect(LABEL_W, yy - rowH * 0.25, w - LABEL_W, rowH * 0.5);
      g.globalAlpha = 1;
    }
    g.strokeStyle = ink;
    g.globalAlpha = isTonic ? 0.35 : inScale ? 0.14 : 0.05;
    g.lineWidth = isTonic ? 1.5 : 1;
    g.beginPath();
    g.moveTo(LABEL_W, yy);
    g.lineTo(w, yy);
    g.stroke();
    if (inScale && rowH > 9) {
      g.globalAlpha = isTonic ? 1 : 0.6;
      g.fillStyle = m === p.target ? accent : ink;
      g.fillText(degree(m, p.tonic), 8, yy);
      g.globalAlpha = 0.45;
      g.fillText(noteName(m, p.notation, true), 28, yy);
    }
    g.globalAlpha = 1;
  }

  // Línea de la voz
  const now = performance.now();
  const span = p.seconds * 1000;
  const x = (t: number) => LABEL_W + ((t - (now - span)) / span) * (w - LABEL_W - 16);
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  let prev: Point | null = null;
  for (const pt of pts) {
    if (pt.t < now - span - 100) continue;
    if (pt.m !== null && prev && prev.m !== null && Math.abs(pt.m - prev.m) < 1.5) {
      const ref = p.target ?? Math.round(pt.m);
      const err = Math.abs(octaveFold((pt.m - ref) * 100));
      g.strokeStyle = err <= 25 ? good : accent;
      g.beginPath();
      g.moveTo(x(prev.t), y(clamp(prev.m, lo, hi)));
      g.lineTo(x(pt.t), y(clamp(pt.m, lo, hi)));
      g.stroke();
    }
    prev = pt;
  }
  // Punto actual
  const last = pts[pts.length - 1];
  if (last && last.m !== null && now - last.t < 200) {
    const ref = p.target ?? Math.round(last.m);
    const err = Math.abs(octaveFold((last.m - ref) * 100));
    g.fillStyle = err <= 25 ? good : accent;
    g.shadowColor = g.fillStyle;
    g.shadowBlur = 16;
    g.beginPath();
    g.arc(x(last.t), y(clamp(last.m, lo, hi)), 7, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  }
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

/** Lleva un desvío en cents al rango −600..600 (ignora octavas). */
export function octaveFold(cents: number) {
  return ((((cents + 600) % 1200) + 1200) % 1200) - 600;
}

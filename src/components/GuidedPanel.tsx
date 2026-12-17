// Modo guiado del afinador: la app pide un grado ("Cantá el 3") y confirma cuando lo sostenés afinado.

import { useEffect, useRef, useState } from 'react';
import { engine } from '../audio/engine';
import { centsFrom, MAJOR_SCALE, noteName, pitchClass, type Notation } from '../audio/music';
import { octaveFold } from './PitchTrace';

export interface Route {
  id: string;
  name: string;
  intro: string;
  /** Grados de la escala mayor (1–8, el 8 es el 1 de arriba). */
  steps: number[];
}

export const ROUTES: Route[] = [
  { id: 'home', name: 'Encontrá el 1', intro: 'El 1 es la nota "casa": la misma que suena en el dron. Cantala con "aaa" hasta que se ponga celeste.', steps: [1, 1, 1] },
  { id: 'scale', name: 'Escala', intro: 'Subí la escala de a un escalón: do, re, mi, fa, sol, la, si, do. Cada número es un escalón.', steps: [1, 2, 3, 4, 5, 6, 7, 8] },
  { id: 'down', name: 'Escala bajando', intro: 'Ahora al revés: desde el 1 de arriba bajá escalón por escalón.', steps: [8, 7, 6, 5, 4, 3, 2, 1] },
  { id: 'chord', name: 'Saltos 1-3-5', intro: 'El 1, el 3 y el 5 forman el acorde. El 3 es la base de las armonías de tercera.', steps: [1, 3, 5, 3, 1] },
];

const TOLERANCE = 30;
const HOLD_MS = 500;

/** Nota MIDI del grado, ubicada dentro del rango vocal. */
export function degreeMidi(step: number, tonic: number, low: number, high: number): number {
  const center = Math.round((low + high) / 2) - 6;
  let base = center - pitchClass(center - tonic); // tónica más cercana por debajo del centro
  if (base < low) base += 12;
  const semis = step === 8 ? 12 : MAJOR_SCALE[step - 1];
  let m = base + semis;
  if (m > high) m -= 12;
  return m;
}

interface Props {
  tonic: number;
  low: number;
  high: number;
  notation: Notation;
  onTarget: (midi: number | null) => void;
}

export function GuidedPanel({ tonic, low, high, notation, onTarget }: Props) {
  const [route, setRoute] = useState<Route>(ROUTES[0]);
  const [index, setIndex] = useState(0);
  const [hold, setHold] = useState(0);
  const [done, setDone] = useState(false);
  const [stuck, setStuck] = useState(false);
  const advancing = useRef(false);

  const step = route.steps[index];
  const target = degreeMidi(step, tonic, low, high);
  const label = step === 8 ? '1' : String(step);

  useEffect(() => {
    onTarget(done ? null : target);
  }, [target, done, onTarget]);

  useEffect(() => () => onTarget(null), [onTarget]);

  // Seguimiento de la voz para el paso actual
  useEffect(() => {
    if (done) return;
    let holdStart: number | null = null;
    const started = performance.now();
    setStuck(false);
    advancing.current = false;
    const off = engine.onPitch((f) => {
      if (advancing.current) return;
      if (f.time - started > 7000) setStuck(true);
      if (f.freq <= 0) {
        holdStart = null;
        setHold(0);
        return;
      }
      const err = Math.abs(octaveFold(centsFrom(f.freq, target)));
      if (err > TOLERANCE) {
        holdStart = null;
        setHold(0);
        return;
      }
      holdStart ??= f.time;
      const p = Math.min(1, (f.time - holdStart) / HOLD_MS);
      setHold(p);
      if (p >= 1) {
        advancing.current = true;
        window.setTimeout(() => {
          setHold(0);
          if (index + 1 >= route.steps.length) setDone(true);
          else setIndex((i) => i + 1);
        }, 350);
      }
    });
    return off;
  }, [target, index, route, done]);

  const choose = (r: Route) => {
    setRoute(r);
    setIndex(0);
    setDone(false);
  };

  const nextRoute = ROUTES[(ROUTES.indexOf(route) + 1) % ROUTES.length];

  return (
    <div className="guided">
      <div className="routes" role="tablist" aria-label="Ejercicios guiados">
        {ROUTES.map((r) => (
          <button key={r.id} role="tab" aria-selected={r.id === route.id} className={`chip ${r.id === route.id ? 'sel' : ''}`} onClick={() => choose(r)}>
            {r.name}
          </button>
        ))}
      </div>

      {done ? (
        <div className="ask done">
          <div className="ask-title">¡Listo!</div>
          <p>Completaste "{route.name}".</p>
          <div className="row">
            <button className="btn" onClick={() => choose(route)}>Repetir</button>
            <button className="btn primary" onClick={() => choose(nextRoute)}>Siguiente: {nextRoute.name}</button>
          </div>
        </div>
      ) : (
        <div className="ask">
          <p className="ask-intro">{route.intro}</p>
          <div className="ask-main">
            <div>
              <div className="ask-title">
                Cantá el <span>{label}</span>
              </div>
              <div className="ask-note">{noteName(target, notation)}{step === 8 ? ' (el de arriba)' : ''}</div>
            </div>
            <button className="btn" onClick={() => engine.playNote(target, 1.2)}>Escuchá la nota</button>
          </div>
          <div className="steps" aria-label={`Paso ${index + 1} de ${route.steps.length}`}>
            {route.steps.map((s, i) => (
              <span key={i} className={i < index ? 'ok' : i === index ? 'cur' : ''}>{s === 8 ? '1' : s}</span>
            ))}
          </div>
          <div className="hold" aria-hidden="true"><div style={{ width: `${hold * 100}%` }} /></div>
          <p className="tip">
            {stuck
              ? 'Tocá "Escuchá la nota", repetila y fijate en la aguja: a la izquierda estás grave, a la derecha agudo.'
              : 'Sostené la nota hasta que la barra se llene. Vale cualquier octava.'}
          </p>
        </div>
      )}
    </div>
  );
}

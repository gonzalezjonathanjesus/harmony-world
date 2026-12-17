// Hook para leer la nota actual a ~30 fps y medidor de cents.

import { useEffect, useRef, useState } from 'react';
import { engine, type PitchFrame } from '../audio/engine';

export function usePitch(): PitchFrame {
  const [frame, setFrame] = useState<PitchFrame>({ freq: 0, clarity: 0, level: 0, time: 0 });
  const latest = useRef(frame);
  useEffect(() => {
    const off = engine.onPitch((f) => (latest.current = f));
    const id = setInterval(() => setFrame(latest.current), 33);
    return () => {
      off();
      clearInterval(id);
    };
  }, []);
  return frame;
}

/** Aguja de −50 a +50 cents. */
export function CentsMeter({ cents, active }: { cents: number; active: boolean }) {
  const c = Math.max(-50, Math.min(50, cents));
  const angle = (c / 50) * 60;
  const ok = Math.abs(cents) <= 10;
  const near = Math.abs(cents) <= 25;
  const cls = !active ? 'idle' : ok ? 'ok' : near ? 'near' : 'off';
  return (
    <div className={`meter ${cls}`}>
      <svg viewBox="0 0 200 116" role="img" aria-label={active ? `${Math.round(cents)} cents` : 'Sin señal'}>
        <path d="M 22 104 A 82 82 0 0 1 178 104" className="meter-arc" />
        <path d="M 79 26 A 82 82 0 0 1 121 26" className="meter-zone" />
        {[-50, -25, 0, 25, 50].map((t) => {
          const a = ((t / 50) * 60 - 90) * (Math.PI / 180);
          return (
            <line key={t} x1={100 + Math.cos(a) * 74} y1={104 + Math.sin(a) * 74} x2={100 + Math.cos(a) * 88} y2={104 + Math.sin(a) * 88} className="meter-tick" />
          );
        })}
        <g style={{ transform: `rotate(${active ? angle : 0}deg)`, transformOrigin: '100px 104px' }} className="needle">
          <line x1="100" y1="104" x2="100" y2="30" />
          <circle cx="100" cy="104" r="6" />
        </g>
      </svg>
      <div className="meter-labels">
        <span>grave</span>
        <strong>{active ? `${cents > 0 ? '+' : ''}${Math.round(cents)}¢` : '—'}</strong>
        <span>agudo</span>
      </div>
    </div>
  );
}

export function LevelBar({ level }: { level: number }) {
  return (
    <div className="level" aria-label="Nivel del micrófono">
      <div style={{ width: `${Math.round(level * 100)}%` }} />
    </div>
  );
}

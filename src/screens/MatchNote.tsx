// Ejercicio "Igualar nota": suena una nota y la cantás. Gana cuando la sostenés afinada.

import { useEffect, useRef, useState } from 'react';
import { engine } from '../audio/engine';
import { centsFrom, freqToMidi, MAJOR_SCALE, noteName, degree, pitchClass } from '../audio/music';
import { PitchTrace, octaveFold } from '../components/PitchTrace';
import { CentsMeter, usePitch } from '../components/live';
import { effectiveRange, getSettings, updateSettings, useSettings } from '../store';

const ROUNDS = 10;
const TOLERANCE = 25; // cents
const HOLD_MS = 450;
const TIMEOUT_MS = 7000;

type Phase = 'intro' | 'listen' | 'sing' | 'result' | 'done';

interface RoundResult {
  target: number;
  ok: boolean;
  avgCents: number;
  timeMs: number;
  octave: number;
  points: number;
}

function pickTarget(low: number, high: number, tonic: number, prev: number | null): number {
  const options: number[] = [];
  for (let m = low + 1; m <= high - 1; m++) {
    if (MAJOR_SCALE.includes(pitchClass(m - tonic)) && m !== prev) options.push(m);
  }
  return options[Math.floor(Math.random() * options.length)] ?? low + 5;
}

export function scoreRound(avgAbsCents: number, timeMs: number): number {
  const accuracy = Math.max(0, 100 - avgAbsCents * 2);
  const speed = Math.max(0, (timeMs - 1000) / 1000) * 6;
  return Math.max(10, Math.round(accuracy - speed));
}

export function MatchNote() {
  const s = useSettings();
  const range = effectiveRange(s);
  const f = usePitch();
  const [phase, setPhase] = useState<Phase>('intro');
  const [target, setTarget] = useState<number | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [remaining, setRemaining] = useState(TIMEOUT_MS);
  const [hold, setHold] = useState(0);
  const timer = useRef<number>(0);

  const startRound = (prev: number | null) => {
    const t = pickTarget(range.low, range.high, s.tonic, prev);
    setTarget(t);
    setPhase('listen');
    engine.playNote(t, 1.4);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase('sing'), 1500);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Seguimiento mientras cantás
  useEffect(() => {
    if (phase !== 'sing' || target === null) return;
    const start = performance.now();
    let holdStart: number | null = null;
    let errs: number[] = [];
    let octave = 0;
    let finished = false;
    const finish = (r: RoundResult) => {
      if (finished) return;
      finished = true;
      setResults((rs) => [...rs, r]);
      setPhase('result');
    };
    const off = engine.onPitch((fr) => {
      const now = fr.time;
      setRemaining(Math.max(0, TIMEOUT_MS - (now - start)));
      if (now - start > TIMEOUT_MS) {
        finish({ target, ok: false, avgCents: 0, timeMs: TIMEOUT_MS, octave: 0, points: 0 });
        return;
      }
      if (fr.freq <= 0) {
        holdStart = null;
        errs = [];
        setHold(0);
        return;
      }
      const err = octaveFold(centsFrom(fr.freq, target));
      if (Math.abs(err) <= TOLERANCE) {
        if (holdStart === null) {
          holdStart = now;
          octave = Math.round((freqToMidi(fr.freq) - target) / 12);
        }
        errs.push(Math.abs(err));
        setHold(Math.min(1, (now - holdStart) / HOLD_MS));
        if (now - holdStart >= HOLD_MS) {
          const avg = errs.reduce((a, b) => a + b, 0) / errs.length;
          const timeMs = holdStart - start;
          finish({ target, ok: true, avgCents: avg, timeMs, octave, points: scoreRound(avg, timeMs) });
        }
      } else {
        holdStart = null;
        errs = [];
        setHold(0);
      }
    });
    return off;
  }, [phase, target]);

  const next = () => {
    if (results.length >= ROUNDS) {
      const total = results.reduce((a, r) => a + r.points, 0);
      if (total > getSettings().bestMatch) updateSettings({ bestMatch: total });
      setPhase('done');
    } else startRound(target);
  };

  const restart = () => {
    setResults([]);
    startRound(null);
  };

  const last = results[results.length - 1];
  const liveErr = target !== null && f.freq > 0 ? octaveFold(centsFrom(f.freq, target)) : 0;
  const total = results.reduce((a, r) => a + r.points, 0);

  if (phase === 'intro') {
    return (
      <section className="screen center">
        <h2>Igualar nota</h2>
        <p className="lead">Suena una nota y la cantás. Cuando la sostenés afinada medio segundo, pasás a la siguiente. Son {ROUNDS} notas.</p>
        <p className="tip">Vale cualquier octava: si la nota te queda muy aguda o muy grave, cantala una octava más abajo o más arriba.</p>
        <button className="btn primary big" onClick={restart}>Empezar</button>
      </section>
    );
  }

  if (phase === 'done') {
    const hits = results.filter((r) => r.ok);
    const avg = hits.length ? hits.reduce((a, r) => a + r.avgCents, 0) / hits.length : 0;
    const avgT = hits.length ? hits.reduce((a, r) => a + r.timeMs, 0) / hits.length : 0;
    return (
      <section className="screen center">
        <h2>{total} puntos</h2>
        <p className="lead">Mejor marca: {Math.max(total, s.bestMatch)}</p>
        <div className="stats">
          <div><strong>{hits.length}/{ROUNDS}</strong><span>notas logradas</span></div>
          <div><strong>{hits.length ? Math.round(avg) : '—'}¢</strong><span>desvío medio</span></div>
          <div><strong>{hits.length ? (avgT / 1000).toFixed(1) : '—'} s</strong><span>hasta encontrarla</span></div>
        </div>
        <ol className="history">
          {results.map((r, i) => (
            <li key={i} className={r.ok ? 'ok' : 'miss'}>
              <span>{noteName(r.target, s.notation, true)}</span>
              <span>{r.ok ? `${Math.round(r.avgCents)}¢ · ${(r.timeMs / 1000).toFixed(1)} s` : 'no salió'}</span>
              <strong>{r.points}</strong>
            </li>
          ))}
        </ol>
        <button className="btn primary big" onClick={restart}>Otra vez</button>
      </section>
    );
  }

  return (
    <section className="screen match">
      <div className="match-top">
        <div className="progress-dots" aria-label={`Nota ${results.length + (phase === 'result' ? 0 : 1)} de ${ROUNDS}`}>
          {Array.from({ length: ROUNDS }, (_, i) => (
            <span key={i} className={i < results.length ? (results[i].ok ? 'ok' : 'miss') : i === results.length ? 'cur' : ''} />
          ))}
        </div>
        <div className="score">{total} pts</div>
      </div>

      <div className="readout">
        <div className="degree">{target !== null ? degree(target, s.tonic) : '·'}</div>
        <div className="readout-side">
          <div className="note">{target !== null ? noteName(target, s.notation, true) : ''}</div>
          <div className="hint">
            {phase === 'listen' && 'Escuchá…'}
            {phase === 'sing' && `Cantá · ${(remaining / 1000).toFixed(0)} s`}
            {phase === 'result' && last && (last.ok ? `¡Bien! +${last.points}${last.octave !== 0 ? ` · ${last.octave > 0 ? 'octava arriba' : 'octava abajo'}` : ''}` : 'Se acabó el tiempo')}
          </div>
        </div>
        <CentsMeter cents={liveErr} active={phase === 'sing' && f.freq > 0} />
      </div>

      <div className="hold" aria-hidden="true"><div style={{ width: `${hold * 100}%` }} /></div>

      <PitchTrace low={range.low} high={range.high} tonic={s.tonic} notation={s.notation} target={target} height={280} />

      <div className="row actions">
        {phase === 'result' ? (
          <button className="btn primary" onClick={next}>{results.length >= ROUNDS ? 'Ver resultado' : 'Siguiente'}</button>
        ) : (
          <>
            <button className="btn" onClick={() => target !== null && engine.playNote(target, 1.4)}>Escuchar de nuevo</button>
            <button
              className="btn ghost"
              onClick={() => {
                if (target === null) return;
                setResults((rs) => [...rs, { target, ok: false, avgCents: 0, timeMs: TIMEOUT_MS, octave: 0, points: 0 }]);
                setPhase('result');
              }}
            >
              Saltar
            </button>
          </>
        )}
      </div>
    </section>
  );
}

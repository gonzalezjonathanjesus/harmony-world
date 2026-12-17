// Calibración del rango vocal: tu nota más grave y más aguda cómodas.

import { useEffect, useRef, useState } from 'react';
import { engine } from '../audio/engine';
import { freqToMidi, nearest, noteName } from '../audio/music';
import { LevelBar, usePitch } from '../components/live';
import { updateSettings, useSettings } from '../store';

type Step = 'low' | 'high' | 'done';
const NEEDED_MS = 1500;

function percentile(xs: number[], p: number) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
}

export function Range({ onDone }: { onDone: () => void }) {
  const s = useSettings();
  const f = usePitch();
  const [step, setStep] = useState<Step>('low');
  const [progress, setProgress] = useState(0);
  const [low, setLow] = useState<number | null>(null);
  const [high, setHigh] = useState<number | null>(null);
  const samples = useRef<number[]>([]);

  useEffect(() => {
    if (step === 'done') return;
    samples.current = [];
    setProgress(0);
    let lastT = 0;
    let voiced = 0;
    const off = engine.onPitch((fr) => {
      const dt = lastT ? fr.time - lastT : 0;
      lastT = fr.time;
      if (fr.freq <= 0) return;
      samples.current.push(freqToMidi(fr.freq));
      voiced += dt;
      setProgress(Math.min(1, voiced / NEEDED_MS));
    });
    return off;
  }, [step]);

  const confirm = () => {
    // Mediana de lo último que sostuviste (~0,8 s)
    const xs = samples.current.slice(-80);
    if (step === 'low') {
      setLow(Math.round(percentile(xs, 0.5)));
      setStep('high');
    } else if (step === 'high') {
      setHigh(Math.round(percentile(xs, 0.5)));
      setStep('done');
    }
  };

  const n = f.freq > 0 ? nearest(f.freq) : null;
  const valid = low !== null && high !== null && high - low >= 7;

  if (step === 'done') {
    return (
      <section className="screen center">
        <h2>Tu rango</h2>
        {valid ? (
          <>
            <p className="range-big">
              {noteName(low!, s.notation, true)} <span>→</span> {noteName(high!, s.notation, true)}
            </p>
            <p className="lead">{high! - low!} semitonos, unas {((high! - low!) / 12).toFixed(1)} octavas. Los ejercicios van a usar notas dentro de este rango.</p>
            <button
              className="btn primary big"
              onClick={() => {
                updateSettings({ range: { low: low!, high: high! } });
                onDone();
              }}
            >
              Guardar
            </button>
          </>
        ) : (
          <p className="lead">El rango salió muy chico (menos de 7 semitonos). Probá de nuevo, cantando bien grave y después bien agudo.</p>
        )}
        <button className="btn ghost" onClick={() => { setLow(null); setHigh(null); setStep('low'); }}>Repetir</button>
      </section>
    );
  }

  return (
    <section className="screen center">
      <p className="step-label">Paso {step === 'low' ? 1 : 2} de 2</p>
      <h2>{step === 'low' ? 'Tu nota más grave' : 'Tu nota más aguda'}</h2>
      <p className="lead">
        {step === 'low'
          ? 'Bajá cantando "aaa" hasta la nota más grave que te salga cómoda, sin forzar, y sostenela.'
          : 'Ahora subí hasta la nota más aguda que te salga cómoda, sin gritar ni forzar, y sostenela.'}
      </p>
      <div className="live-note">{n ? noteName(n.midi, s.notation, true) : '…'}</div>
      <LevelBar level={f.level} />
      <div className="ring" style={{ ['--p' as string]: progress }}>
        <span>{Math.round(progress * 100)}%</span>
      </div>
      <button className="btn primary big" disabled={progress < 1} onClick={confirm}>Listo</button>
    </section>
  );
}

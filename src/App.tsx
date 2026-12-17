import { useState } from 'react';
import { engine } from './audio/engine';
import { noteName } from './audio/music';
import { MatchNote } from './screens/MatchNote';
import { Range } from './screens/Range';
import { Tuner } from './screens/Tuner';
import { updateSettings, useSettings } from './store';

type Screen = 'home' | 'tuner' | 'match' | 'range';

const TITLES: Record<Screen, string> = {
  home: 'Harmony World',
  tuner: 'Afinador con dron',
  match: 'Igualar nota',
  range: 'Tu rango vocal',
};

export function App() {
  const s = useSettings();
  const [screen, setScreen] = useState<Screen>('home');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = async (to: Screen) => {
    setError(null);
    setBusy(true);
    try {
      await engine.start();
      setScreen(to);
      window.scrollTo(0, 0);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(
        /denied|NotAllowed|Permission/i.test(msg)
          ? 'No hay permiso para usar el micrófono. Habilitalo en los ajustes del navegador y probá de nuevo.'
          : msg,
      );
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    engine.stopDrone();
    setScreen('home');
    window.scrollTo(0, 0);
  };

  return (
    <div className="app">
      <header className="top">
        {screen !== 'home' ? (
          <button className="back" onClick={back} aria-label="Volver al inicio">←</button>
        ) : (
          <Logo />
        )}
        <h1>{TITLES[screen]}</h1>
        <button
          className="chip notation"
          onClick={() => updateSettings({ notation: s.notation === 'latin' ? 'letters' : 'latin' })}
          aria-label="Cambiar nombres de notas"
        >
          {s.notation === 'latin' ? 'Do Re Mi' : 'C D E'}
        </button>
      </header>

      {screen === 'home' && (
        <main className="home">
          <section className="hero">
            <Staff />
            <div>
              <p className="tag">Fase 0 · prototipo</p>
              <h2>Escuchá, cantá y mirá tu voz en tiempo real.</h2>
              <p className="lead">Esta primera versión prueba que el micrófono detecta bien tu voz. Empezá por medir tu rango y seguí con el afinador guiado.</p>
            </div>
          </section>

          <div className="listen">
            <span>¿Cómo vas a escuchar?</span>
            <div className="segmented" role="radiogroup" aria-label="Salida de audio">
              {(
                [
                  ['headphones', 'Auriculares'],
                  ['speaker', 'Parlante del celu'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  role="radio"
                  aria-checked={s.inputMode === mode}
                  className={s.inputMode === mode ? 'sel' : ''}
                  onClick={() => {
                    updateSettings({ inputMode: mode });
                    engine.setInputMode(mode);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="tip">
              {s.inputMode === 'headphones'
                ? 'La opción más precisa: el micrófono escucha solo tu voz.'
                : 'El dron suena más fuerte y brillante, y el celu filtra su propio sonido del micrófono. Si la nota salta o se confunde, probá con auriculares.'}
            </p>
          </div>

          {error && <p className="error" role="alert">{error}</p>}

          <div className="cards">
            <button className="card" disabled={busy} onClick={() => go('range')}>
              <span className="num">1</span>
              <strong>Medí tu rango</strong>
              <span>{s.range ? `${noteName(s.range.low, s.notation, true)} a ${noteName(s.range.high, s.notation, true)}` : 'Tu nota más grave y más aguda. 1 minuto.'}</span>
            </button>
            <button className="card" disabled={busy} onClick={() => go('tuner')}>
              <span className="num">2</span>
              <strong>Afinador con dron</strong>
              <span>Cantá la escala sobre la tónica y mirá cada grado.</span>
            </button>
            <button className="card" disabled={busy} onClick={() => go('match')}>
              <span className="num">3</span>
              <strong>Igualar nota</strong>
              <span>{s.bestMatch ? `Mejor marca: ${s.bestMatch} puntos` : '10 notas para cantar afinado.'}</span>
            </button>
          </div>
        </main>
      )}
      {screen === 'tuner' && <Tuner />}
      {screen === 'match' && <MatchNote />}
      {screen === 'range' && <Range onDone={() => setScreen('home')} />}
    </div>
  );
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="11" cy="16" r="8" fill="var(--accent)" />
      <circle cx="21" cy="16" r="8" fill="var(--good)" opacity="0.85" />
    </svg>
  );
}

/** Ilustración: una melodía y su tercera arriba, como dos líneas que viajan juntas. */
function Staff() {
  const melody = [0, 1, 2, 1, 3, 2, 4, 2];
  const third = [2, 3, 4, 3, 5, 4, 6, 4];
  const x = (i: number) => 20 + i * 40;
  const y = (d: number) => 150 - d * 16;
  const path = (ds: number[]) => ds.map((d, i) => `${i ? 'L' : 'M'}${x(i)} ${y(d)}`).join(' ');
  return (
    <svg className="staff" viewBox="0 0 320 170" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((d) => (
        <line key={d} x1="0" x2="320" y1={y(d)} y2={y(d)} />
      ))}
      <path d={path(melody)} className="line-a" />
      <path d={path(third)} className="line-b" />
      {melody.map((d, i) => <circle key={`a${i}`} cx={x(i)} cy={y(d)} r="7" className="dot-a" />)}
      {third.map((d, i) => <circle key={`b${i}`} cx={x(i)} cy={y(d)} r="7" className="dot-b" />)}
    </svg>
  );
}

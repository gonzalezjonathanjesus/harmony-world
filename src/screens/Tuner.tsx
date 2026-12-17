// Afinador con dron. Modo guiado (la app te pide grados) o libre (cantás lo que quieras).

import { useEffect, useState } from 'react';
import { engine } from '../audio/engine';
import { nearest, noteName, degree, keyName } from '../audio/music';
import { PitchTrace } from '../components/PitchTrace';
import { GuidedPanel } from '../components/GuidedPanel';
import { CentsMeter, LevelBar, usePitch } from '../components/live';
import { effectiveRange, updateSettings, useSettings } from '../store';

export function Tuner() {
  const s = useSettings();
  const f = usePitch();
  const guided = s.tunerMode === 'guided';
  const [drone, setDrone] = useState(engine.droneOn);
  const [target, setTarget] = useState<number | null>(null);
  const range = effectiveRange(s);
  const n = f.freq > 0 ? nearest(f.freq) : null;

  // En modo guiado el dron arranca solo: es la referencia de todo el ejercicio.
  useEffect(() => {
    if (guided && !engine.droneOn) {
      engine.startDrone(s.tonic);
      setDrone(true);
    }
  }, [guided]);

  useEffect(() => () => engine.stopDrone(), []);

  const toggleDrone = () => {
    if (drone) engine.stopDrone();
    else engine.startDrone(s.tonic);
    setDrone(!drone);
  };

  const setKey = (pc: number) => {
    updateSettings({ tonic: pc });
    if (drone) engine.startDrone(pc);
  };

  return (
    <section className="screen tuner">
      <div className="segmented" role="tablist" aria-label="Modo">
        <button role="tab" aria-selected={guided} className={guided ? 'sel' : ''} onClick={() => updateSettings({ tunerMode: 'guided' })}>Guiado</button>
        <button role="tab" aria-selected={!guided} className={!guided ? 'sel' : ''} onClick={() => updateSettings({ tunerMode: 'free' })}>Libre</button>
      </div>

      {guided && <GuidedPanel tonic={s.tonic} low={range.low} high={range.high} notation={s.notation} onTarget={setTarget} />}

      <div className="readout">
        <div className="degree">{n ? degree(n.midi, s.tonic) : '·'}</div>
        <div className="readout-side">
          <div className="note">{n ? noteName(n.midi, s.notation, true) : 'Cantá algo'}</div>
          <div className="hint">{n ? `estás cantando el ${degree(n.midi, s.tonic)} de ${keyName(s.tonic, s.notation)} mayor` : 'el número grande es el grado que cantás'}</div>
        </div>
        <CentsMeter cents={n?.cents ?? 0} active={!!n} />
      </div>

      <PitchTrace low={range.low} high={range.high} tonic={s.tonic} notation={s.notation} target={guided ? target : null} height={guided ? 260 : 320} />
      <LevelBar level={f.level} />

      <div className="panel">
        <div className="row">
          <button className={`btn ${drone ? 'on' : ''}`} onClick={toggleDrone} aria-pressed={drone}>
            {drone ? 'Apagar dron' : 'Prender dron'}
          </button>
          <label className="slider">
            Volumen del dron
            <input
              id="drone-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.droneVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateSettings({ droneVolume: v });
                engine.setDroneVolume(v);
              }}
            />
          </label>
        </div>
        <div className="keys" role="radiogroup" aria-label="Tonalidad">
          {Array.from({ length: 12 }, (_, pc) => (
            <button key={pc} role="radio" aria-checked={s.tonic === pc} className={`chip ${s.tonic === pc ? 'sel' : ''}`} onClick={() => setKey(pc)}>
              {keyName(pc, s.notation)}
            </button>
          ))}
        </div>
        {!guided && (
          <p className="tip">
            Modo libre: cantá lo que quieras y mirá qué grado es. Las líneas del gráfico son los grados de la escala; la línea de tu voz se pone celeste cuando estás afinado.
          </p>
        )}
      </div>
    </section>
  );
}

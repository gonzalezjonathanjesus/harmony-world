// Afinador en vivo con dron: ves qué nota cantás, su grado y cuántos cents te desviás.

import { useEffect, useState } from 'react';
import { engine } from '../audio/engine';
import { nearest, noteName, degree, keyName } from '../audio/music';
import { PitchTrace } from '../components/PitchTrace';
import { CentsMeter, LevelBar, usePitch } from '../components/live';
import { effectiveRange, updateSettings, useSettings } from '../store';

export function Tuner() {
  const s = useSettings();
  const f = usePitch();
  const [drone, setDrone] = useState(engine.droneOn);
  const range = effectiveRange(s);
  const n = f.freq > 0 ? nearest(f.freq) : null;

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
      <div className="readout">
        <div className="degree">{n ? degree(n.midi, s.tonic) : '·'}</div>
        <div className="readout-side">
          <div className="note">{n ? noteName(n.midi, s.notation, true) : 'Cantá algo'}</div>
          <div className="hint">grado en {keyName(s.tonic, s.notation)} mayor</div>
        </div>
        <CentsMeter cents={n?.cents ?? 0} active={!!n} />
      </div>

      <PitchTrace low={range.low} high={range.high} tonic={s.tonic} notation={s.notation} />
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
        <p className="tip">
          Prendé el dron y cantá la escala: 1, 2, 3, 4, 5, 6, 7, 1. Los números de la izquierda son los grados; la línea se pone celeste cuando estás afinado.
        </p>
      </div>
    </section>
  );
}

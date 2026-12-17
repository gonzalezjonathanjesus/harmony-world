# Harmony World · Fase 0

Prototipo del detector de afinación: dron, afinador en vivo con grados, ejercicio "Igualar nota" y medición de rango vocal.

## Probarlo en la compu

Necesitás Node.js 20 o más nuevo.

```
npm install
npm run dev
```

Abrí la dirección `http://localhost:5173` que aparece en la terminal. Usá auriculares.

## Publicarlo para el celular

El micrófono solo funciona con https (o en localhost). La carpeta `dist/` ya está compilada: cualquier hosting estático con https sirve (GitHub Pages, Netlify, Vercel). Desde el celular, "Agregar a pantalla de inicio" la instala como app.

## Estructura

- `src/audio/yin.ts`: detector YIN (función pura, con tests en `tests/`).
- `src/audio/pitch.worklet.ts`: corre el detector en el hilo de audio.
- `src/audio/engine.ts`: micrófono, dron y notas guía.
- `src/screens/`: Afinador, Igualar nota y Rango.

`npm test` corre los tests del detector.

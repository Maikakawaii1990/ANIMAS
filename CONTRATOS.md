# ÁNIMAS — Contratos entre módulos

Juego de investigación paranormal cooperativo-en-espíritu (un jugador) ambientado en Galicia, España.
Mapa: **Pazo de Valdeorras** (casa señorial gallega de granito, noche de lluvia, hórreo y cruceiro fuera).
Todo el texto visible está en **español de España**. Three.js r187, ES modules, Vite. Sin assets externos:
todas las texturas se generan proceduralmente (canvas / shaders) y todo el audio con WebAudio.

## Propiedad de archivos (cada agente SOLO edita sus carpetas)
| Carpeta | Dueño |
|---|---|
| `src/core/*`, `src/main.js`, `index.html` | Orquestador (no tocar salvo bug bloqueante; avísalo en tu informe) |
| `src/world/*` | Agente MUNDO (pazo, materiales, texturas, puertas, física de objetos, interruptores) |
| `src/render/*` | Agente RENDER (renderer, postproceso, lluvia, partículas, linterna volumétrica, color) |
| `src/ghost/*` | Agente FANTASMA (tipos, IA, cacerías, pruebas, modelo/shader del fantasma) |
| `src/equipment/*` | Agente EQUIPO (herramientas, modelos 3D de cada herramienta en mano) |
| `src/ui/*`, `src/audio/*` | Agente INTERFAZ+AUDIO (menús, HUD, diario, furgoneta, resultados, sonido) |

## Contexto compartido `ctx` (creado en `src/main.js`)
```js
ctx = {
  THREE, renderer, scene, camera,          // camera: PerspectiveCamera, hija de player.head
  bus,                                     // EventBus: on(evt, fn) / off / emit(evt, data)
  input,                                   // input.down(code), input.pressed(code), input.mouse {dx,dy,lmb,rmb}, input.locked
  player,                                  // ver abajo
  world: null,                             // lo rellena MUNDO
  physics: null,                           // lo rellena MUNDO
  ghost: null,                             // lo rellena FANTASMA
  equipment: null,                         // lo rellena EQUIPO
  ui: null, audio: null,                   // INTERFAZ+AUDIO
  post: null,                              // RENDER
  state: 'menu' | 'loading' | 'playing' | 'paused' | 'dead' | 'results',
  settings: { quality: 'alta'|'media'|'baja', sensitivity, volume, difficulty: 'aficionado'|'intermedio'|'profesional' },
  time: { now, dt, elapsed },              // segundos
  round: { ghostType, ghostName, journalEvidence:Set, guessedType, objectives:[], startTime, sanity },
}
```

## Interfaces que cada módulo exporta
- **MUNDO** `src/world/index.js` → `export async function createWorld(ctx)` que devuelve y asigna `ctx.world`:
  ```js
  { root:Object3D,
    colliders: Box3[],                 // colisiones estáticas del jugador (mundo, AABB)
    rooms: [{ id, name /* 'Cocina' */, box:Box3, lights:[Light], switch?:Object3D, floorY }],
    roomAt(vec3) -> room|null,
    doors: [{ mesh, open:0..1, locked, slam(), push(force) }],
    interactables: Object3D[],         // cada uno con userData.onInteract(ctx) y userData.label ('Encender luz')
    playerSpawn: Vector3, vanPos: Vector3, exitBox: Box3,
    fuseBox: { on:boolean, toggle() },
    update(dt) }
  ```
  `ctx.physics` → `{ props:[{mesh,body}], throwNearest(pos, radius, force)->bool, update(dt) }`
- **RENDER** `src/render/index.js` → `export function createRender(ctx)` → `ctx.post = { render(), resize(w,h), setFlashlight(on), flicker(amount), setSanityFx(0..1), update(dt) }`. Configura `renderer` (tonemapping ACES, sombras, colorSpace sRGB), entorno, cielo nocturno, lluvia, niebla, postproceso. **El bucle llama `ctx.post.render()` en vez de `renderer.render`.**
- **FANTASMA** `src/ghost/index.js` → `export function createGhost(ctx)` → `ctx.ghost = { type, name, room, mesh, hunting:boolean, evidence:[...], update(dt), reset() }`. Eventos emitidos más abajo.
- **EQUIPO** `src/equipment/index.js` → `export function createEquipment(ctx)` → `ctx.equipment = { slots:[...3], active, flashlightOn, select(i), use(), drop(), pickup(), update(dt), loadout }`.
- **INTERFAZ** `src/ui/index.js` → `export function createUI(ctx)`; **AUDIO** `src/audio/index.js` → `export function createAudio(ctx)` → `ctx.audio = { play(name, {pos, volume, rate}), loop(name,…)->handle, setListener(), update(dt) }`. Nombres de sonido: `'pasos'`, `'puerta_cruje'`, `'portazo'`, `'interruptor'`, `'susurro'`, `'grito'`, `'latido'`, `'lluvia'`, `'trueno'`, `'radio_estatica'`, `'psicofonia'`, `'cem_pitido'`, `'objeto_cae'`, `'respiracion'`, `'campana'`, `'risa'`.

## Pruebas (7) — `src/ghost/evidence.js` es la fuente de verdad
| id | Nombre en juego | Herramienta |
|---|---|---|
| `cem5` | CEM nivel 5 | Detector CEM |
| `psicofonia` | Psicofonía | Radio de onda corta |
| `huellas` | Huellas | Linterna UV |
| `bajo_cero` | Temperaturas bajo cero | Termómetro |
| `escritura` | Escritura en la libreta | Libreta de ánimas |
| `orbes` | Fuegos fatuos (orbes) | Cámara de vídeo |
| `sombra` | Silueta en el proyector | Proyector láser |

Consumibles: Cirio (vela), Crucifijo, Agua bendita, Sal, Ramillete de romero (equivalente a salvia/sahumerio), Termo de caldo (cordura).

## Eventos del bus (nombre → datos)
- `ghost:interact` {pos, kind:'puerta'|'luz'|'objeto'|'escritura'|'huella'} — FANTASMA emite; MUNDO/EQUIPO reaccionan
- `ghost:emf` {pos, level 2..5}
- `ghost:hunt:start` {}, `ghost:hunt:end` {}, `ghost:visible` {on}
- `ghost:voice` {pos, text} — psicofonía
- `player:died` {}, `player:sanity` {value}
- `lights:flicker` {pos, amount}
- `round:start` {}, `round:end` {correct, ghostType, reward}
- `journal:changed` {evidence:Set, guess}

## Bucle (src/main.js)
`input.update → player.update → world.update → physics.update → ghost.update → equipment.update → audio.update → ui.update → post.update → post.render`

## Reglas de calidad
- Objetivo visual: terror realista AAA. PBR con `MeshStandardMaterial`/`MeshPhysicalMaterial`, mapas normal/roughness/AO generados proceduralmente, sombras suaves, oclusión ambiental, polvo en el aire, lluvia en ventanas.
- 60 FPS en una GPU de gama media en 'alta'. Reutiliza geometrías y materiales. Nada de `new` por frame.
- Sin `console.error` en ejecución. Ejecuta `npm run build` para comprobar que compila.
- Captura de pantalla de prueba: `node tools/shot.mjs <nombre> [escena]` (ver tools/shot.mjs) → `shots/<nombre>.png`.

## Añadidos (vinculantes)
### API extra del FANTASMA (la usa EQUIPO)
- `ghost.hasEvidence(id) -> bool`
- `ghost.emfAt(pos) -> 0..5`  (nivel CEM en ese punto según interacciones recientes; 5 solo si tiene `cem5`)
- `ghost.temperatureAt(pos) -> °C` (habitación del fantasma fría; bajo 0 solo si tiene `bajo_cero`)
- `ghost.trySpiritBox(pos, dark:boolean) -> string|null` (respuesta en español si tiene `psicofonia`, está cerca y está oscuro)
- `ghost.tryWrite(bookObject) -> bool` (si tiene `escritura` y la libreta está en su habitación, garabatea)
- Huellas: el fantasma crea mallas/decals con `userData.uvOnly = true` (invisibles por defecto). EQUIPO las hace visibles cuando el cono de la linterna UV las alcanza.
- Orbes: sprites en la **capa 2** de Three.js (`obj.layers.set(2)`); la cámara principal NO ve la capa 2; la pantalla de la cámara de vídeo de EQUIPO sí (`cam.layers.enable(2)`).
- `ghost.distanceTo(pos)`, `ghost.position` (Vector3), `ghost.roomId`.
- Durante una cacería la linterna y equipos eléctricos parpadean: EQUIPO escucha `ghost:hunt:start/end` y mira `ghost.position` (< 10 m ⇒ parpadeo).
- `GHOST_TYPES` en `src/ghost/types.js`: `[{ id, name, description, evidence:[3 ids], strengths, weaknesses }]` y `EVIDENCE` en `src/ghost/evidence.js`: `[{ id, name, tool }]`. La UI los importa para el diario.

### Linterna
EQUIPO es dueño de la linterna (`SpotLight` con sombras, hija de la cámara; tecla **F**) y la expone en `ctx.equipment.flashlight`. RENDER lee esa luz para el haz volumétrico/polvo y llama nada más. `ctx.post.setFlashlight(on)` puede ser no-op.

### Flujo de ronda
Menú (UI) → "Investigar" → `ctx.startRound()` + `ctx.setState('playing')`. El jugador aparece junto a la furgoneta, fuera del pazo. MUNDO pone en la furgoneta un interactuable "Terminar investigación" que emite `round:finish:request`. La UI muestra resultados (tipo elegido en el diario vs `ctx.ghost.type`, tiempo, cordura media, recompensa en €) y vuelve al menú. Muerte (`player:died`) → pantalla de muerte → resultados.
`Esc` → pausa (UI). `J` → diario (UI). `1/2/3` o rueda → ranura; `Q` soltar/lanzar; `E` interactuar/recoger; `G` usar objeto secundario; `F` linterna; clic izquierdo usar/encender herramienta; `V` hablar a la radio (abre preguntas predefinidas en la UI y emite `player:ask` {text}).

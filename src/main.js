import * as THREE from 'three';
import { EventBus } from './core/bus.js';
import { createInput } from './core/input.js';
import { createPlayer } from './core/player.js';
import { createWorld } from './world/index.js';
import { createRender } from './render/index.js';
import { createGhost } from './ghost/index.js';
import { createEquipment } from './equipment/index.js';
import { createUI } from './ui/index.js';
import { createAudio } from './audio/index.js';

// Parámetros de depuración / capturas:
//   ?shot=1               arranca directamente en 'playing', sin menú, y expone window.__ctx
//   &cam=x,y,z,yaw,pitch  coloca la cámara
//   &ghost=visible        fuerza el fantasma visible (para revisar el modelo)
//   &tool=<id>            equipa esa herramienta
//   &lights=on|off        enciende o apaga todas las luces de la casa
const params = new URLSearchParams(location.search);
const SHOT = params.has('shot');

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: SHOT });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.03, 400);

const saved = JSON.parse(localStorage.getItem('animas.settings') || '{}');
const ctx = {
  THREE, renderer, scene, camera,
  bus: new EventBus(),
  input: createInput(renderer.domElement),
  world: null, physics: null, ghost: null, equipment: null, ui: null, audio: null, post: null,
  state: 'loading',
  settings: { quality: 'alta', sensitivity: 1, volume: 0.8, difficulty: 'intermedio', ...saved },
  time: { now: 0, dt: 0, elapsed: 0 },
  round: null,
  params, SHOT,
  setState(s) { const prev = ctx.state; ctx.state = s; ctx.bus.emit('state', { prev, state: s }); },
  saveSettings() { localStorage.setItem('animas.settings', JSON.stringify(ctx.settings)); },
};
window.__ctx = ctx;

ctx.player = createPlayer(ctx);

async function boot() {
  ctx.audio = createAudio(ctx);
  createRender(ctx);
  await createWorld(ctx);
  createEquipment(ctx);
  createGhost(ctx);
  createUI(ctx);

  ctx.player.teleport(ctx.world.playerSpawn, ctx.world.playerSpawnYaw ?? 0);

  if (SHOT) {
    ctx.startRound?.();
    ctx.setState('playing');
    const cam = params.get('cam');
    if (cam) {
      const [x, y, z, yaw = 0, pitch = 0] = cam.split(',').map(Number);
      ctx.player.teleport(new THREE.Vector3(x, y, z), yaw);
      ctx.player.pitch = pitch;
      ctx.player.freeze = true;
    }
    const lights = params.get('lights');
    if (lights) for (const r of ctx.world.rooms) for (const l of r.lights || []) l.visible = lights === 'on';
    if (params.get('tool')) ctx.equipment?.equipById?.(params.get('tool'));
    if (params.get('ghost') === 'visible') ctx.ghost?.debugShow?.();
  } else {
    ctx.setState('menu');
  }
  window.__ready = true;
}

// Ronda nueva: la usa la UI (botón "Investigar") y el modo captura.
ctx.startRound = () => {
  ctx.round = {
    ghostType: null, ghostName: null,
    journalEvidence: new Set(), guessedType: null,
    objectives: [], startTime: ctx.time.elapsed,
  };
  ctx.player.alive = true;
  ctx.player.sanity = 100;
  ctx.player.teleport(ctx.world.playerSpawn, ctx.world.playerSpawnYaw ?? 0);
  ctx.ghost?.reset();
  ctx.bus.emit('round:start', {});
};

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  ctx.post?.resize(innerWidth, innerHeight);
});

let last = performance.now();
function frame() {
  const nowMs = performance.now(); const dt = Math.min((nowMs - last) / 1000, 1 / 20); last = nowMs;
  ctx.time.dt = dt;
  ctx.time.elapsed += dt;
  ctx.time.now = performance.now();
  if (ctx.world) {
    const live = ctx.state !== 'paused';
    ctx.player.update(live ? dt : 0);
    if (live) {
      ctx.world.update?.(dt);
      ctx.physics?.update?.(dt);
      if (ctx.state === 'playing') ctx.ghost?.update?.(dt);
      ctx.equipment?.update?.(dt);
    }
    ctx.audio?.update?.(dt);
    ctx.ui?.update?.(dt);
    ctx.post?.update?.(dt);
    if (ctx.post) ctx.post.render(); else renderer.render(scene, camera);
  }
  ctx.input.update();
  requestAnimationFrame(frame);
}

boot().then(frame).catch((e) => {
  console.error(e);
  document.getElementById('ui').innerHTML = `<pre style="color:#f66;padding:20px;font:14px monospace">Error al cargar:\n${e.stack || e}</pre>`;
});

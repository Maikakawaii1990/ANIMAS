// Banco de pruebas aislado de RENDER (no depende de MUNDO/FANTASMA/EQUIPO/UI).
// Abre /src/render/harness/rtest.html?rtest=1&cam=x,y,z,yaw,pitch
import * as THREE from 'three';
import { EventBus } from '../../core/bus.js';
import { createInput } from '../../core/input.js';
import { createPlayer } from '../../core/player.js';
import { createRender } from '../index.js';

const params = new URLSearchParams(location.search);
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.03, 400);
const ctx = {
  THREE, renderer, scene, camera, bus: new EventBus(), input: createInput(renderer.domElement),
  world: null, physics: null, ghost: null, equipment: null, ui: null, audio: null, post: null,
  state: 'playing', settings: { quality: params.get('q') || 'alta', sensitivity: 1, volume: 0.8, difficulty: 'intermedio' },
  time: { now: 0, dt: 0, elapsed: 0 }, round: null, params, SHOT: true,
  setState(s) { ctx.state = s; },
};
window.__ctx = ctx;
ctx.player = createPlayer(ctx);
createRender(ctx);
ctx.world = { root: new THREE.Group(), rooms: [], roomAt: () => null, colliders: [], interactables: [], update() {} };
const cam = (params.get('cam') || '0,0,0,0,0').split(',').map(Number);
ctx.player.teleport(new THREE.Vector3(cam[0], cam[1], cam[2]), cam[3] || 0);
ctx.player.pitch = cam[4] || 0; ctx.player.freeze = true;
if (params.get('hunt') === '1') setTimeout(() => ctx.bus.emit('ghost:hunt:start', {}), 500);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); ctx.post.resize(innerWidth, innerHeight); });
let last = performance.now();
function frame() {
  const now = performance.now(); const dt = Math.min((now - last) / 1000, 0.05); last = now;
  ctx.time.dt = dt; ctx.time.elapsed += dt; ctx.time.now = now;
  ctx.player.update(dt);
  ctx.post.update(dt);
  ctx.post.render();
  ctx.input.update();
  requestAnimationFrame(frame);
}
setTimeout(() => { window.__ready = true; }, 300);
frame();

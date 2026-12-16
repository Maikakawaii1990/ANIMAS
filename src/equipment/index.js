import * as THREE from 'three';
import { createFlashlight } from './flashlight.js';
import { createTable } from './table.js';
import { EMF } from './items/emf.js';
import { Radio } from './items/radio.js';
import { UVLight } from './items/uv.js';
import { Thermometer } from './items/thermo.js';
import { Book } from './items/book.js';
import { VideoCam } from './items/videocam.js';
import { Projector } from './items/projector.js';
import { Crucifix, Cirio, Romero, Sal, Termo } from './items/consumables.js';

// Catálogo: id → clase. Los ids son los que acepta `&tool=<id>` en la URL.
export const CATALOG = {
  cem: EMF, radio: Radio, uv: UVLight, termometro: Thermometer, libreta: Book,
  videocamara: VideoCam, proyector: Projector,
  crucifijo: Crucifix, cirio: Cirio, romero: Romero, sal: Sal, termo: Termo,
};

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

export function createEquipment(ctx) {
  const { scene, camera, bus } = ctx;
  const flash = createFlashlight(ctx);

  // Rig de la mano: hijo de la cámara; balanceo e inercia se aplican aquí
  const hand = new THREE.Group();
  hand.name = 'mano';
  camera.add(hand);

  const all = [];        // todos los objetos existentes
  const slots = [null, null, null];
  const ray = new THREE.Raycaster();
  const sway = { x: 0, y: 0, sx: 0, sy: 0, switchT: 1, switching: null, useKick: 0 };
  const physTargets = [];

  const eq = {
    slots, active: 0, flashlight: flash.light, placed: [], items: all, CATALOG, hand,
    get flashlightOn() { return flash.on; },
    set flashlightOn(v) { flash.set(!!v); },
    get current() { return slots[eq.active]; },
    loadout: null,

    select(i) {
      i = ((i % 3) + 3) % 3;
      if (i === eq.active && sway.switchT >= 1) return;
      sway.switching = { from: eq.active, to: i };
      sway.switchT = 0;
      eq.active = i;
      ctx.audio?.play('objeto_cae', { volume: 0.06, rate: 2.2 });
      changed();
    },
    use() { const it = slots[eq.active]; if (it && sway.switchT > 0.6) { it.use(); sway.useKick = 1; changed(); } },
    secondary() {
      let it = slots[eq.active];
      if (!it || !it.consumable) it = slots.find((s) => s && s.consumable);
      if (it) { it.secondary(); sway.useKick = 1; changed(); }
    },
    drop() {
      const it = slots[eq.active];
      if (!it) return;
      throwItem(it, 2.2);
      changed();
    },
    pickup(objOrItem) {
      const it = objOrItem?.userData?.equipment ?? objOrItem;
      if (!it || !(it.root)) return false;
      let i = slots[eq.active] ? slots.indexOf(null) : eq.active;
      if (i < 0) { // inventario lleno: intercambia con la ranura activa
        const cur = slots[eq.active];
        const at = it.root.getWorldPosition(new THREE.Vector3());
        detachFromWorld(it);
        placeAt(cur, at);
        i = eq.active;
      } else detachFromWorld(it);
      slots[i] = it;
      it.state = 'stored';
      hand.add(it.root);
      it.root.position.copy(it.handPos); it.root.rotation.copy(it.handRot);
      it.setShadows(false);
      it.onPicked();
      ctx.audio?.play('objeto_cae', { volume: 0.15, rate: 1.6 });
      if (i !== eq.active) eq.select(i); else { sway.switchT = 0; sway.switching = { from: i, to: i }; }
      changed();
      return true;
    },
    equipById(id) {
      let it = all.find((x) => x.id === id && x.state !== 'hand' && x.state !== 'stored');
      if (!it) { const C = CATALOG[id]; if (!C) return null; it = register(new C(ctx)); }
      eq.active = 0;
      if (slots[0]) { const old = slots[0]; slots[0] = null; placeAt(old, ctx.player.position.clone().add(new THREE.Vector3(0.5, 0, 0.5))); }
      eq.pickup(it);
      eq.active = 0; sway.switchT = 1; sway.switching = null;
      if (it.electric && !it.on) it.setOn(true);
      it.forceOn?.();
      changed();
      return it;
    },
    update,
    reset,
  };
  ctx.equipment = eq;

  function changed() {
    for (const it of all) it.root.userData.label = it.label();
    bus.emit('equipment:changed', { slots, active: eq.active });
  }

  function register(it) {
    all.push(it);
    it.root.userData.onInteract = (c, obj) => { if (it.state === 'world' || it.state === 'table') eq.pickup(it); };
    it.root.userData.label = it.label();
    it.manager = eq;
    return it;
  }

  // ---------- mundo: colocar / lanzar / recoger ----------
  function interactables() { return ctx.world?.interactables; }
  function addInteractable(it) { const l = interactables(); if (l && !l.includes(it.root)) l.push(it.root); }
  function removeInteractable(it) { const l = interactables(); if (!l) return; const i = l.indexOf(it.root); if (i >= 0) l.splice(i, 1); }

  function detachFromWorld(it) {
    removeInteractable(it);
    const i = eq.placed.indexOf(it); if (i >= 0) eq.placed.splice(i, 1);
    const s = slots.indexOf(it); if (s >= 0) slots[s] = null;
    if (it.state === 'table' && eq.loadout) eq.loadout.taken(it);
    it.settle = null;
  }

  function placeAt(it, pos, onTable = false) {
    const s = slots.indexOf(it); if (s >= 0) slots[s] = null;
    scene.add(it.root);
    it.model.visible = true;
    it.root.position.copy(pos).add(_v.set(0, it.restY, 0));
    it.root.quaternion.setFromEuler(it.restRot);
    it.state = onTable ? 'table' : 'world';
    it.setShadows(true);
    addInteractable(it);
    if (!onTable) { if (!eq.placed.includes(it)) eq.placed.push(it); it.onPlaced(); }
  }
  eq.placeAt = placeAt;

  function throwItem(it, speed) {
    const s = slots.indexOf(it); if (s >= 0) slots[s] = null;
    it.root.updateWorldMatrix(true, false);
    scene.attach(it.root);
    it.model.visible = true;
    camera.getWorldDirection(_v);
    it.vel.copy(_v).multiplyScalar(speed).addScaledVector(UP, 0.9);
    it.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4);
    it.state = 'flying';
    it.flightT = 0;
    it.yawOnPlace = ctx.player.yaw;
    it.setShadows(true);
    ctx.audio?.play('objeto_cae', { volume: 0.12, rate: 1.4 });
  }

  function physicsTargets() {
    physTargets.length = 0;
    if (ctx.world?.root) physTargets.push(ctx.world.root);
    if (eq.loadout?.root) physTargets.push(eq.loadout.root);
    return physTargets;
  }

  function stepFlying(it, dt) {
    it.flightT += dt;
    it.vel.y -= 9.81 * dt;
    const p = it.root.position;
    _v.copy(it.vel).multiplyScalar(dt);
    const len = _v.length();
    let landed = false;
    if (len > 1e-5) {
      ray.set(p, _v2.copy(_v).divideScalar(len));
      ray.far = len + it.restY + 0.02;
      const hits = ray.intersectObjects(physicsTargets(), true);
      const h = hits.find((x) => x.object.isMesh && x.face && !x.object.userData.noCollide && x.object.material?.visible !== false && !isOwnItem(x.object));
      if (h) {
        const n = _v2.copy(h.face.normal).transformDirection(h.object.matrixWorld);
        if (n.y > 0.55) {
          landed = true;
          p.copy(h.point);
          land(it, h.point);
        } else {
          const vn = it.vel.dot(n);
          it.vel.addScaledVector(n, -2 * vn).multiplyScalar(0.35);
          p.copy(h.point).addScaledVector(n, 0.04);
          ctx.audio?.play('objeto_cae', { pos: p, volume: 0.3, rate: 1.3 });
        }
      } else p.add(_v);
    }
    if (!landed) {
      _q.setFromEuler(_e.set(it.angVel.x * dt, it.angVel.y * dt, it.angVel.z * dt));
      it.root.quaternion.multiply(_q);
      const gh = ctx.world?.groundHeight?.(p);
      const floor = gh ?? (ctx.world?.root ? -50 : 0);
      if (p.y < floor || it.flightT > 5) land(it, _v.set(p.x, gh ?? 0, p.z));
    }
  }

  function isOwnItem(o) { while (o) { if (o.userData?.equipment) return true; o = o.parent; } return false; }

  function land(it, at) {
    const target = new THREE.Quaternion().setFromEuler(it.restRot);
    const yaw = it.faceOnPlace ? it.yawOnPlace : Math.random() * Math.PI * 2;
    target.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
    it.settle = { from: it.root.quaternion.clone(), to: target, t: 0, y0: at.y };
    it.root.position.set(at.x, at.y + it.restY, at.z);
    it.state = 'world';
    it.vel.set(0, 0, 0);
    addInteractable(it);
    if (!eq.placed.includes(it)) eq.placed.push(it);
    ctx.audio?.play('objeto_cae', { pos: it.root.position, volume: 0.55, rate: 0.9 + Math.random() * 0.3 });
    it.onPlaced();
    changed();
  }

  // ---------- entrada ----------
  function handleInput() {
    const inp = ctx.input;
    if (ctx.state !== 'playing' || !inp.locked || !ctx.player.alive) return;
    if (inp.pressed('Digit1')) eq.select(0);
    if (inp.pressed('Digit2')) eq.select(1);
    if (inp.pressed('Digit3')) eq.select(2);
    if (inp.mouse.wheel) eq.select(eq.active + Math.sign(inp.mouse.wheel));
    if (inp.mouse.lmbPressed) eq.use();
    if (inp.pressed('KeyQ')) eq.drop();
    if (inp.pressed('KeyG')) eq.secondary();
    if (inp.pressed('KeyF')) flash.toggle();
  }

  // ---------- caza: parpadeo ----------
  let hunting = false;
  bus.on('ghost:hunt:start', () => { hunting = true; });
  bus.on('ghost:hunt:end', () => { hunting = false; });
  bus.on('round:start', () => reset());

  function reset() {
    for (const it of all) {
      if (it.state === 'hand' || it.state === 'stored' || it.state === 'world' || it.state === 'flying') { detachFromWorld(it); }
      it.resetItem?.();
      if (it.electric) it.on = false;
    }
    slots.fill(null);
    eq.placed.length = 0;
    eq.loadout?.restock(all);
    changed();
  }

  // ---------- bucle ----------
  const camPos = new THREE.Vector3();
  function update(dt) {
    handleInput();
    flash.setHuntNear(hunting || ctx.ghost?.hunting ? (ctx.ghost?.position ? camera.getWorldPosition(camPos).distanceTo(ctx.ghost.position) < 10 : true) : false);
    flash.update(dt);

    // balanceo de la mano
    const m = ctx.input.mouse;
    const look = ctx.state === 'playing' && ctx.input.locked;
    sway.x += ((look ? m.dx : 0) * 0.00035 - sway.x) * Math.min(1, dt * 8);
    sway.y += ((look ? m.dy : 0) * 0.00035 - sway.y) * Math.min(1, dt * 8);
    sway.x = THREE.MathUtils.clamp(sway.x, -0.06, 0.06); sway.y = THREE.MathUtils.clamp(sway.y, -0.06, 0.06);
    const ph = ctx.player.stepPhase * Math.PI;
    const sp = Math.min(1.4, ctx.player.speed / 1.75);
    const breathe = Math.sin(ctx.time.elapsed * 1.3) * 0.0025;
    hand.position.set(
      -sway.x * 0.5 + Math.sin(ph * 0.5) * 0.012 * sp,
      sway.y * 0.4 - Math.abs(Math.sin(ph)) * 0.01 * sp + breathe - (ctx.player.sprinting ? 0.03 : 0),
      0);
    hand.rotation.set(sway.y * 1.2 + Math.abs(Math.sin(ph)) * 0.02 * sp, -sway.x * 1.4, Math.sin(ph * 0.5) * 0.02 * sp);

    // animación de cambio: baja el anterior, sube el nuevo
    sway.useKick = Math.max(0, sway.useKick - dt * 5);
    if (sway.switchT < 1) sway.switchT = Math.min(1, sway.switchT + dt * 3.2);
    const st = sway.switchT;
    const showIdx = st < 0.5 && sway.switching ? sway.switching.from : eq.active;
    const down = st < 0.5 ? st / 0.5 : 1 - (st - 0.5) / 0.5;      // 0 → 1 → 0
    const ease = down * down * (3 - 2 * down);
    for (let i = 0; i < 3; i++) {
      const it = slots[i]; if (!it) continue;
      const vis = i === showIdx;
      it.state = i === eq.active ? 'hand' : 'stored';
      it.model.visible = vis;
      if (vis) {
        it.root.position.copy(it.handPos);
        it.root.position.y -= ease * 0.28;
        it.root.position.z += sway.useKick * 0.015;
        it.root.rotation.set(it.handRot.x - ease * 0.9 + sway.useKick * 0.05, it.handRot.y, it.handRot.z + ease * 0.3);
        it.handAnim?.(it.root, dt);
      }
    }

    // objetos en el mundo
    for (const it of all) {
      if (it.state === 'flying') stepFlying(it, dt);
      if (it.settle) {
        const s = it.settle; s.t = Math.min(1, s.t + dt * 5);
        const k = 1 - Math.pow(1 - s.t, 3);
        it.root.quaternion.slerpQuaternions(s.from, s.to, k);
        it.root.position.y = s.y0 + it.restY + Math.sin(s.t * Math.PI) * 0.02;
        if (s.t >= 1) it.settle = null;
      }
      it.glitch = hunting && it.electric && ctx.ghost?.position && it.root.getWorldPosition(_v).distanceTo(ctx.ghost.position) < 10 ? 1 : 0;
      it.update(dt);
    }
    eq.loadout?.update?.(dt);
  }

  // ---------- inventario inicial (mesa de equipo) ----------
  for (const id of Object.keys(CATALOG)) register(new CATALOG[id](ctx));
  eq.loadout = createTable(ctx, all, placeAt);
  changed();

  // Modo captura: linterna encendida por defecto para ver el objeto
  if (ctx.SHOT && ctx.params.get('flash') !== '0') flash.set(true);
  return eq;
}

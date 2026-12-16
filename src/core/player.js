import * as THREE from 'three';

// Controlador en primera persona: cápsula contra AABB, agacharse, correr con aguante,
// balanceo de cámara, raycast de interacción y cordura.
const EYE = 1.62, CROUCH_EYE = 1.05, RADIUS = 0.28;
const WALK = 1.75, SPRINT = 3.1, CROUCH = 0.95;

export function createPlayer(ctx) {
  const { camera } = ctx;
  const body = new THREE.Object3D();         // posición de los pies
  const head = new THREE.Object3D();         // yaw en body, pitch en head
  body.add(head);
  head.add(camera);
  head.position.y = EYE;
  ctx.scene.add(body);

  const vel = new THREE.Vector3();
  const tmpBox = new THREE.Box3();
  const ray = new THREE.Raycaster();
  ray.far = 2.2;
  const center = new THREE.Vector2(0, 0);
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), wish = new THREE.Vector3();

  const player = {
    body, head,
    yaw: 0, pitch: 0,
    get position() { return body.position; },
    eyeHeight: EYE,
    crouching: false,
    sprinting: false,
    stamina: 1,
    speed: 0,                 // m/s actual (lo usa el fantasma para oír pasos)
    sanity: 100,
    alive: true,
    focus: null,              // interactable apuntado
    focusLabel: '',
    hidden: false,
    stepPhase: 0,
    freeze: false,
    teleport(v, yaw = 0) { body.position.copy(v); player.yaw = yaw; player.pitch = 0; vel.set(0, 0, 0); },
    eyePosition(out = new THREE.Vector3()) { return head.getWorldPosition(out); },
    lookDirection(out = new THREE.Vector3()) { return camera.getWorldDirection(out); },
    addSanity(d) {
      player.sanity = THREE.MathUtils.clamp(player.sanity + d, 0, 100);
      ctx.bus.emit('player:sanity', { value: player.sanity });
    },
    kill() {
      if (!player.alive) return;
      player.alive = false;
      ctx.bus.emit('player:died', {});
    },
    update(dt) {
      const input = ctx.input;
      const playing = ctx.state === 'playing' && player.alive && !player.freeze;
      if (playing && input.locked) {
        const s = 0.0022 * (ctx.settings.sensitivity ?? 1);
        player.yaw -= input.mouse.dx * s;
        player.pitch -= input.mouse.dy * s;
        player.pitch = THREE.MathUtils.clamp(player.pitch, -1.45, 1.45);
      }
      body.rotation.y = player.yaw;
      head.rotation.x = player.pitch;

      // Movimiento
      let mx = 0, mz = 0;
      if (playing) {
        if (input.down('KeyW')) mz -= 1;
        if (input.down('KeyS')) mz += 1;
        if (input.down('KeyA')) mx -= 1;
        if (input.down('KeyD')) mx += 1;
        if (input.pressed('KeyC') || input.pressed('ControlLeft')) player.crouching = !player.crouching;
      }
      const moving = mx !== 0 || mz !== 0;
      player.sprinting = playing && moving && input.down('ShiftLeft') && !player.crouching && player.stamina > 0.05;
      player.stamina = THREE.MathUtils.clamp(player.stamina + (player.sprinting ? -dt / 3.5 : dt / 5), 0, 1);
      const target = player.crouching ? CROUCH : player.sprinting ? SPRINT : WALK;

      fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      right.set(-fwd.z, 0, fwd.x);
      wish.set(0, 0, 0).addScaledVector(fwd, -mz).addScaledVector(right, mx);
      if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(target);
      const accel = moving ? 12 : 14;
      vel.x += (wish.x - vel.x) * Math.min(1, accel * dt);
      vel.z += (wish.z - vel.z) * Math.min(1, accel * dt);
      player.speed = Math.hypot(vel.x, vel.z);

      moveAxis(0, vel.x * dt);
      moveAxis(2, vel.z * dt);
      // Suelo (escaleras / desniveles): el mundo puede exponer groundHeight(pos) -> y
      const gh = ctx.world?.groundHeight?.(body.position);
      if (gh !== undefined && gh !== null) body.position.y += (gh - body.position.y) * Math.min(1, 18 * dt);

      // Altura de ojos y balanceo
      const eyeTarget = player.crouching ? CROUCH_EYE : EYE;
      player.eyeHeight += (eyeTarget - player.eyeHeight) * Math.min(1, 10 * dt);
      const prevPhase = player.stepPhase;
      player.stepPhase += player.speed * dt * (player.sprinting ? 2.6 : 2.2);
      const bob = Math.sin(player.stepPhase * Math.PI) * 0.035 * Math.min(1, player.speed / WALK);
      head.position.y = player.eyeHeight + Math.abs(bob) - 0.017;
      camera.position.x = Math.sin(player.stepPhase * Math.PI * 0.5) * 0.012 * Math.min(1, player.speed / WALK);
      camera.rotation.z = Math.sin(player.stepPhase * Math.PI * 0.5) * 0.006 * Math.min(1, player.speed / WALK);
      if (Math.floor(prevPhase) !== Math.floor(player.stepPhase) && player.speed > 0.3) {
        ctx.audio?.play('pasos', { pos: body.position, volume: player.crouching ? 0.25 : player.sprinting ? 0.9 : 0.55, rate: 0.9 + Math.random() * 0.2 });
        ctx.bus.emit('player:step', { pos: body.position.clone(), loud: player.sprinting });
      }

      // Interacción
      player.focus = null; player.focusLabel = '';
      const list = ctx.world?.interactables;
      if (playing && list?.length) {
        ray.setFromCamera(center, camera);
        const hits = ray.intersectObjects(list, true);
        if (hits.length) {
          let o = hits[0].object;
          while (o && !o.userData.onInteract) o = o.parent;
          if (o) { player.focus = o; player.focusLabel = o.userData.label || 'Usar'; }
        }
        if (player.focus && input.pressed('KeyE')) player.focus.userData.onInteract(ctx, player.focus);
      }

      // Cordura: baja a oscuras dentro de la casa durante la partida
      if (ctx.state === 'playing' && player.alive) {
        const room = ctx.world?.roomAt?.(body.position);
        if (room) {
          const lit = room.lights?.some((l) => l.visible && l.intensity > 0.01) && ctx.world.fuseBox?.on !== false;
          const mult = { aficionado: 0.6, intermedio: 1, profesional: 1.5 }[ctx.settings.difficulty] ?? 1;
          if (!lit) player.addSanity(-dt * 0.12 * mult);
        }
      }
    },
  };

  function moveAxis(axis, d) {
    if (d === 0) return;
    const p = body.position;
    p.setComponent(axis, p.getComponent(axis) + d);
    const cols = ctx.world?.colliders;
    if (!cols) return;
    const h = player.crouching ? 1.1 : 1.75;
    tmpBox.min.set(p.x - RADIUS, p.y + 0.25, p.z - RADIUS);
    tmpBox.max.set(p.x + RADIUS, p.y + h, p.z + RADIUS);
    const doorCols = ctx.world.dynamicColliders?.() ?? [];
    for (const list of [cols, doorCols]) {
      for (const b of list) {
        if (!b.intersectsBox(tmpBox)) continue;
        if (d > 0) p.setComponent(axis, b.min.getComponent(axis) - RADIUS - 0.001);
        else p.setComponent(axis, b.max.getComponent(axis) + RADIUS + 0.001);
        tmpBox.min.setComponent(axis, p.getComponent(axis) - RADIUS);
        tmpBox.max.setComponent(axis, p.getComponent(axis) + RADIUS);
      }
    }
  }

  return player;
}

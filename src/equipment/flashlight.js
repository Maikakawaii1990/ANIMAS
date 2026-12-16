import * as THREE from 'three';
import { flashlightCookie } from './lib/tex.js';

// Linterna de pecho: SpotLight hija de la cámara, con cookie del reflector, sombras e inercia.
export function createFlashlight(ctx) {
  const { camera } = ctx;
  const q = ctx.settings.quality;
  const rig = new THREE.Group();            // aplica una inercia suave respecto a la cámara
  rig.position.set(0.09, -0.24, 0.05);     // a la altura del pecho, algo a la derecha
  camera.add(rig);

  const light = new THREE.SpotLight(0xfff1dc, 0, 32, 0.46, 0.55, 2);
  light.name = 'linterna';
  light.map = flashlightCookie();
  light.castShadow = true;
  const ms = q === 'alta' ? 1024 : 512;
  light.shadow.mapSize.set(ms, ms);
  light.shadow.camera.near = 0.12;
  light.shadow.camera.far = 26;
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.025;
  light.shadow.radius = 3;
  rig.add(light);
  light.add(light.target);
  light.target.position.set(0, 0.07, -1);  // compensa la altura del pecho: apunta al centro de la vista a ~4 m
  light.userData.baseIntensity = 38;       // candelas aprox. (decay físico 2)

  // Rebote cercano: una luz muy débil que hace legible el objeto en la mano y la ropa
  const bounce = new THREE.PointLight(0xffe6c8, 0, 1.1, 2);
  bounce.position.set(0.05, -0.05, -0.25);
  camera.add(bounce);

  const st = { on: false, power: 0, flicker: 1, flickT: 0, swayX: 0, swayY: 0, battery: 1, huntNear: false };
  const fl = {
    light, rig, bounce,
    get on() { return st.on; },
    set(on) {
      if (on === st.on) return;
      st.on = on;
      ctx.audio?.play('interruptor', { volume: 0.4, rate: on ? 1.9 : 1.7 });
      ctx.post?.setFlashlight?.(on);
      ctx.bus.emit('equipment:changed', { flashlight: on });
    },
    toggle() { fl.set(!st.on); },
    setHuntNear(v) { st.huntNear = v; },
    update(dt) {
      // encendido con una pequeña rampa (LED con driver)
      st.power += ((st.on ? 1 : 0) - st.power) * Math.min(1, dt * (st.on ? 30 : 40));
      // parpadeo en cacería: patrón irregular de cortes y caídas
      if (st.huntNear) {
        st.flickT -= dt;
        if (st.flickT <= 0) {
          const r = Math.random();
          st.flicker = r < 0.45 ? 0 : r < 0.7 ? 0.15 + Math.random() * 0.3 : 1;
          st.flickT = 0.03 + Math.random() * (st.flicker === 0 ? 0.25 : 0.12);
        }
      } else st.flicker += (1 - st.flicker) * Math.min(1, dt * 20);
      const k = st.power * st.flicker;
      light.intensity = light.userData.baseIntensity * k;
      bounce.intensity = 0.05 + 0.16 * k;
      // inercia: el haz se retrasa ligeramente respecto a la mirada
      const m = ctx.input.mouse;
      const look = ctx.state === 'playing' && ctx.input.locked;
      st.swayX += ((look ? -m.dx : 0) * 0.0009 - st.swayX) * Math.min(1, dt * 9);
      st.swayY += ((look ? -m.dy : 0) * 0.0009 - st.swayY) * Math.min(1, dt * 9);
      const bob = ctx.player.stepPhase * Math.PI;
      const sp = Math.min(1, ctx.player.speed / 1.75);
      rig.rotation.y = -st.swayX * 0.6 + Math.sin(bob * 0.5) * 0.012 * sp;
      rig.rotation.x = -st.swayY * 0.6 + Math.abs(Math.sin(bob)) * 0.01 * sp;
    },
  };
  return fl;
}

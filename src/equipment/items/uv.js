import * as THREE from 'three';
import { Item } from '../item.js';
import { mat, add, lathe, rbox, cyl, decal } from '../lib/mat.js';
import { uvCookie, labelTex } from '../lib/tex.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();

// Linterna ultravioleta (395 nm): revela huellas y marcas con userData.uvOnly = true
export class UVLight extends Item {
  constructor(ctx) {
    super(ctx, { id: 'uv', name: 'Linterna UV', icon: '🔦', electric: true,
      handPos: [0.15, -0.16, -0.36], handRot: [0.06, 0.06, 0.0],
      restRot: [0, 0, 0], restY: 0.02 });
    this.targets = []; this.scanT = 0;
    this.build();
    this.makeHitbox(0.06, 0.06, 0.2);
    ctx.bus.on('ghost:interact', (e) => { if (e?.kind === 'huella') this.scanT = 0; });
  }

  build() {
    const m = this.model;
    // perfil de revolución (eje Y) → se gira para apuntar a -Z
    const body = new THREE.Group();
    body.rotation.x = -Math.PI / 2;     // +Y del torno → -Z
    m.add(body);
    const L = 0.17;
    const alu = mat('alu', { color: 0x2b2440 });   // aluminio anodizado violeta oscuro
    const prof = [[0, -L / 2], [0.011, -L / 2], [0.0128, -L / 2 + 0.002], [0.0128, -L / 2 + 0.03], [0.0122, -L / 2 + 0.032],
      [0.0122, 0.02], [0.0135, 0.03], [0.019, 0.06], [0.0205, 0.064], [0.0205, L / 2 - 0.002], [0.019, L / 2], [0.0165, L / 2], [0.0165, L / 2 - 0.004], [0, L / 2 - 0.004]];
    add(body, lathe(prof, 48), alu);
    // tramo moleteado de agarre
    add(body, cyl(0.0126, 0.0126, 0.075, 40, true), mat('knurl', { color: 0x1f1a2e, metal: 0.8 }), [0, -0.01, 0]);
    // aletas de disipación en la cabeza
    for (let i = 0; i < 4; i++) add(body, new THREE.TorusGeometry(0.0158 + i * 0.0006, 0.0011, 8, 40), alu, [0, 0.034 + i * 0.006, 0], [Math.PI / 2, 0, 0]);
    // bisel frontal almenado
    add(body, new THREE.TorusGeometry(0.0188, 0.0018, 10, 48), mat('chrome', { color: 0x777788 }), [0, L / 2, 0], [Math.PI / 2, 0, 0]);
    // reflector y LEDs
    const refl = add(body, lathe([[0.004, L / 2 - 0.012], [0.017, L / 2 - 0.004]], 32), mat('chrome'), [0, 0, 0]);
    refl.material = refl.material.clone(); refl.material.side = THREE.DoubleSide;
    this.ledMat = new THREE.MeshStandardMaterial({ color: 0x1a0830, emissive: 0x8a3cff, emissiveIntensity: 0, roughness: 0.2 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : 0.0095;
      add(body, rbox(0.0035, 0.0012, 0.0035, 0.0005, 1), this.ledMat, [Math.cos(a) * r, L / 2 - 0.0055, Math.sin(a) * r]);
    }
    const lens = new THREE.MeshPhysicalMaterial({ color: 0x6a2aa8, roughness: 0.04, transparent: true, opacity: 0.35, clearcoat: 1, metalness: 0 });
    add(body, cyl(0.0168, 0.0168, 0.0015, 40), lens, [0, L / 2 - 0.0025, 0]);
    // botón de cola
    add(body, lathe([[0, -L / 2 - 0.006], [0.006, -L / 2 - 0.006], [0.0085, -L / 2 - 0.002], [0.009, -L / 2]], 24), mat('rubber'));
    // clip de bolsillo
    add(m, rbox(0.004, 0.0012, 0.055, 0.0005, 1), mat('chrome', { color: 0x9999a0 }), [0, 0.0135, 0.035]);
    // serigrafía
    const lab = labelTex(256, 64, (g, w, h) => { g.fillStyle = '#c8b8ff'; g.font = 'bold 30px Arial'; g.fillText('UV 395nm', 10, 42); g.fillStyle = '#ffcc33'; g.fillText('⚠', 200, 44); });
    const d = decal(m, 0.04, 0.01, lab, [-0.0124, 0, 0.0], [0, -Math.PI / 2, Math.PI / 2]);
    d.position.set(-0.0127, 0, 0.0);
    // luz (hija de root, no se oculta nunca)
    this.light = new THREE.SpotLight(0x7a30ff, 0, 9, 0.38, 0.5, 2);
    this.light.map = uvCookie();
    this.light.position.set(0, 0, -0.09);
    this.root.add(this.light);
    this.light.add(this.light.target);
    this.light.target.position.set(0, 0, -1);
  }

  scan() {
    const list = this.targets; list.length = 0;
    this.ctx.scene.traverse((o) => { if (o.userData?.uvOnly) list.push(o); });
  }

  update(dt) {
    const active = this.on && (this.state === 'hand' || this.state === 'world');
    const flick = this.glitch ? (Math.random() < 0.4 ? 0 : 1) : 1;
    this.light.intensity = active ? 14 * flick : 0;
    this.ledMat.emissiveIntensity = active ? 8 * flick : 0;
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scan(); this.scanT = 0.5; }
    const cosA = Math.cos(this.light.angle);
    if (active) {
      this.light.getWorldPosition(_p);
      this.light.target.getWorldPosition(_d).sub(_p).normalize();
    }
    for (const o of this.targets) {
      let lit = false;
      if (active && flick) {
        o.getWorldPosition(_v).sub(_p);
        const dist = _v.length();
        if (dist < 7 && _v.dot(_d) / dist > cosA) lit = true;
      }
      const u = o.userData;
      u.uvGlow = lit ? Math.min(1, (u.uvGlow ?? 0) + dt * 6) : Math.max(0, (u.uvGlow ?? 0) - dt / 4);  // ~4 s de desvanecimiento
      if (u.uvLitBy && u.uvLitBy !== this && !lit) continue;
      u.uvLitBy = lit ? this : null;
      o.visible = u.uvGlow > 0.01;
      if (o.material) {
        if (!u._uvMat) { u._uvMat = true; o.material = o.material.clone(); o.material.transparent = true; u._baseOpacity = o.material.opacity ?? 1; }
        o.material.opacity = u._baseOpacity * u.uvGlow;
      }
      if (lit && !u._uvReported) { u._uvReported = true; this.ctx.bus.emit('equipment:evidence', { id: 'huellas', tool: this.id, object: o }); }
    }
  }
}

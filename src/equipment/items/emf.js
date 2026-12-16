import * as THREE from 'three';
import { Item } from '../item.js';
import { mat, rbox, add, screw, decal, cyl, roundRectShape, extrude } from '../lib/mat.js';
import { labelTex } from '../lib/tex.js';

const LED_COLORS = [0x22ff44, 0x9dff1a, 0xffd21a, 0xff7a10, 0xff1a10];
const _v = new THREE.Vector3();

// Detector CEM de cinco LEDs (inspirado en los medidores de campo de mano)
export class EMF extends Item {
  constructor(ctx) {
    super(ctx, { id: 'cem', name: 'Detector CEM', icon: '📶', electric: true,
      handPos: [0.155, -0.165, -0.34], handRot: [-0.42, -0.28, -0.06],
      restRot: [-Math.PI / 2, 0, 0], restY: 0.0125 });
    this.level = 0; this.shown = 0; this.beepT = 0; this.eventLevel = 0; this.eventT = 0; this.reportedT = 0;
    this.build();
    this.makeHitbox(0.09, 0.17, 0.06);
    ctx.bus.on('ghost:emf', (e) => {
      if (!e?.pos) return;
      const d = this.worldPos(_v).distanceTo(e.pos);
      if (d < 2.2) { this.eventLevel = Math.max(this.eventLevel, d < 1 ? e.level : Math.max(2, e.level - 1)); this.eventT = 2.5; }
    });
  }

  build() {
    const m = this.model;
    const body = mat('plasticDark', { color: 0x1a1b1d });
    // carcasa principal con cintura (dos volúmenes biselados)
    add(m, rbox(0.064, 0.098, 0.024, 0.009, 4), body, [0, 0.022, 0]);
    add(m, rbox(0.056, 0.07, 0.022, 0.009, 4), body, [0, -0.052, 0]);
    // zona de agarre goma en laterales
    const rub = mat('rubber');
    add(m, rbox(0.006, 0.062, 0.02, 0.0025, 2), rub, [-0.0285, -0.05, 0]);
    add(m, rbox(0.006, 0.062, 0.02, 0.0025, 2), rub, [0.0285, -0.05, 0]);
    // marco frontal elevado para los LEDs
    const bezel = mat('plasticDark', { color: 0x2b2d31 });
    const sh = roundRectShape(0.054, 0.034, 0.006);
    for (let i = 0; i < 5; i++) {
      const h = new THREE.Path(); h.absarc(-0.02 + i * 0.01, 0.002, 0.0036, 0, Math.PI * 2, true); sh.holes.push(h);
    }
    const bz = add(m, extrude(sh, 0.003, 0.0012, 2), bezel, [0, 0.05, 0.0125]);
    bz.userData.noShadow = true;
    // serigrafía
    const face = labelTex(512, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#d9d4c8'; g.font = 'bold 44px Arial'; g.textAlign = 'center';
      g.fillText('CEM · 5', w / 2, 70);
      g.font = '26px Arial'; g.fillStyle = '#a9a49a';
      g.fillText('DETECTOR DE CAMPOS', w / 2, 112);
      // escala de colores
      const cols = ['#2f2', '#9f2', '#fd2', '#f82', '#f22'];
      for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.fillRect(56 + i * 82, 150, 70, 10); }
      g.fillStyle = '#d9d4c8'; g.font = 'bold 30px Arial';
      ['<2', '2', '5', '10', '20'].forEach((t, i) => g.fillText(t, 91 + i * 82, 200));
      g.font = '22px Arial'; g.fillStyle = '#9a958b'; g.fillText('mG', w / 2, 236);
      g.strokeStyle = '#6e6a62'; g.lineWidth = 3; g.strokeRect(30, 280, w - 60, 2);
      g.font = 'bold 30px Arial'; g.fillStyle = '#c8c2b6'; g.fillText('ÁNIMAS', w / 2, 340);
      g.font = '20px Arial'; g.fillStyle = '#8f8a80'; g.fillText('Investigación paranormal · Galicia', w / 2, 372);
      g.fillStyle = '#b22'; g.beginPath(); g.arc(w / 2, 440, 26, 0, 7); g.fill();
      g.fillStyle = '#ddd'; g.font = 'bold 18px Arial'; g.fillText('PULSAR', w / 2, 492);
    });
    decal(m, 0.05, 0.05, face, [0, 0.003, 0.01205], [0, 0, 0], { roughness: 0.6 });
    // botón de pulsar (rojo, abajo)
    add(m, cyl(0.0055, 0.006, 0.004, 24), mat('plasticColor', { color: 0x9c1a14 }), [0, -0.02, 0.0125], [Math.PI / 2, 0, 0]);
    // LEDs: lente + reflector cromado
    this.leds = [];
    for (let i = 0; i < 5; i++) {
      const lm = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(LED_COLORS[i]).multiplyScalar(0.18), emissive: LED_COLORS[i], emissiveIntensity: 0, roughness: 0.15, clearcoat: 1, transmission: 0, transparent: false });
      const led = add(m, new THREE.SphereGeometry(0.0033, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), lm, [-0.02 + i * 0.01, 0.052, 0.0128], [Math.PI / 2, 0, 0]);
      add(m, new THREE.TorusGeometry(0.0036, 0.0006, 8, 24), mat('chrome'), [-0.02 + i * 0.01, 0.052, 0.0135]);
      this.leds.push(lm);
    }
    // sensor superior (antena interna, tapa gris)
    add(m, rbox(0.04, 0.006, 0.018, 0.0025, 2), mat('plasticDark', { color: 0x3a3c40 }), [0, 0.072, 0]);
    // interruptor deslizante en el lateral
    add(m, rbox(0.003, 0.012, 0.006, 0.001, 1), mat('plasticDark', { color: 0x555555 }), [0.0325, 0.03, 0]);
    // tapa de pilas atrás con tornillos
    add(m, rbox(0.05, 0.07, 0.002, 0.002, 2), mat('plasticDark', { color: 0x151617 }), [0, -0.035, -0.0118]);
    screw(this.model, [0, -0.072, -0.0131], [0, Math.PI, 0]);
    screw(this.model, [-0.024, 0.06, -0.0124], [0, Math.PI, 0]);
    screw(this.model, [0.024, 0.06, -0.0124], [0, Math.PI, 0]);
    // anilla del cordón
    add(m, new THREE.TorusGeometry(0.005, 0.0012, 8, 20), mat('chrome', { color: 0x888888 }), [0, -0.09, 0], [0, Math.PI / 2, 0]);
    // cordón (curva)
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.093, 0), new THREE.Vector3(0.006, -0.11, 0.004), new THREE.Vector3(0.004, -0.13, 0.01), new THREE.Vector3(-0.004, -0.145, 0.008)]);
    add(m, new THREE.TubeGeometry(curve, 16, 0.0016, 6), mat('fabric', { color: 0x1a1a22 }));
    this.probe = new THREE.Object3D(); this.probe.position.set(0, 0.07, 0); m.add(this.probe);
  }

  update(dt) {
    const ctx = this.ctx;
    this.eventT -= dt; if (this.eventT <= 0) this.eventLevel = 0;
    let lvl = 0;
    if (this.on) {
      this.probe.getWorldPosition(_v);
      const g = ctx.ghost?.emfAt?.(_v) ?? 0;
      lvl = Math.max(1, Math.round(g), this.eventLevel);
      if (this.glitch > 0 && Math.random() < this.glitch * 0.5) lvl = 1 + Math.floor(Math.random() * 5);
      if (ctx.params?.get('emf')) lvl = +ctx.params.get('emf');
    }
    this.level = lvl;
    // los LEDs reaccionan con algo de inercia (como el original)
    this.shown += (lvl - this.shown) * Math.min(1, dt * 14);
    const t = ctx.time.elapsed;
    for (let i = 0; i < 5; i++) {
      const lit = this.shown > i + 0.5 ? 1 : this.shown > i ? (this.shown - i) * 2 - 1 : 0;
      this.leds[i].emissiveIntensity = Math.max(0, lit) * (6 + Math.sin(t * 50 + i) * 0.3);
    }
    // pitido: más rápido y agudo cuanto mayor el nivel
    if (this.on && lvl >= 2 && (this.state === 'hand' || this.state === 'world')) {
      this.beepT -= dt;
      if (this.beepT <= 0) {
        ctx.audio?.play('cem_pitido', { pos: this.worldPos(_v), volume: this.state === 'hand' ? 0.5 : 0.7, rate: 0.7 + lvl * 0.18 });
        this.beepT = [0, 0, 0.7, 0.42, 0.2, 0.08][lvl];
      }
    }
    if (lvl >= 5 && !ctx.params?.get('emf')) {
      this.reportedT -= dt;
      if (this.reportedT <= 0) { ctx.bus.emit('equipment:evidence', { id: 'cem5', tool: this.id, pos: this.worldPos(new THREE.Vector3()) }); this.reportedT = 3; }
    }
  }
}

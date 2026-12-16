import * as THREE from 'three';
import { Item } from '../item.js';
import { mat, add, rbox, cyl, extrude, screw, decal, bevelCyl } from '../lib/mat.js';
import { canvas, labelTex } from '../lib/tex.js';

const _v = new THREE.Vector3();

// Termómetro digital de infrarrojos (pistola) con pantalla LCD retroiluminada
export class Thermometer extends Item {
  constructor(ctx) {
    super(ctx, { id: 'termometro', name: 'Termómetro', icon: '🌡️', electric: true,
      handPos: [0.16, -0.17, -0.33], handRot: [0.12, 0.1, 0.0],
      restRot: [0, 0, Math.PI / 2], restY: 0.02 });
    this.temp = 14; this.display = 14; this.dispT = 0; this.breathT = 0; this.frost = 0; this.reported = false;
    this.build();
    this.makeHitbox(0.06, 0.16, 0.16, [0, -0.03, 0]);
  }

  build() {
    const m = this.model;
    // perfil lateral (x = adelante, y = arriba), extruido en el ancho
    const s = new THREE.Shape();
    s.moveTo(-0.045, 0.0);
    s.lineTo(-0.045, 0.035);
    s.quadraticCurveTo(-0.045, 0.046, -0.034, 0.046);
    s.lineTo(0.05, 0.042);
    s.quadraticCurveTo(0.068, 0.04, 0.068, 0.026);
    s.lineTo(0.068, 0.012);
    s.quadraticCurveTo(0.068, 0.0, 0.055, -0.002);
    s.lineTo(0.02, -0.004);
    s.lineTo(0.012, -0.012);   // guardamonte
    s.lineTo(0.008, -0.03);
    s.quadraticCurveTo(0.004, -0.04, -0.004, -0.04);
    s.lineTo(-0.008, -0.045);
    s.lineTo(-0.002, -0.1);
    s.quadraticCurveTo(0.0, -0.112, -0.012, -0.114);
    s.lineTo(-0.036, -0.114);
    s.quadraticCurveTo(-0.046, -0.112, -0.044, -0.1);
    s.lineTo(-0.03, -0.02);
    s.quadraticCurveTo(-0.045, -0.014, -0.045, 0.0);
    const shellGeo = extrude(s, 0.03, 0.006, 4, 24);
    shellGeo.rotateY(Math.PI / 2);         // x del perfil → -z
    const yellow = mat('plasticColor', { color: 0xd8a21c });
    const dark = mat('plasticDark', { color: 0x222326 });
    add(m, shellGeo, dark);
    // carcasa bicolor: franja amarilla en la parte superior
    const band = new THREE.Shape();
    band.moveTo(-0.046, 0.02); band.lineTo(-0.046, 0.035); band.quadraticCurveTo(-0.046, 0.047, -0.034, 0.047);
    band.lineTo(0.05, 0.043); band.quadraticCurveTo(0.069, 0.041, 0.069, 0.026); band.lineTo(0.069, 0.016); band.lineTo(-0.046, 0.02);
    const bandGeo = extrude(band, 0.034, 0.0065, 3, 16); bandGeo.rotateY(Math.PI / 2);
    add(m, bandGeo, yellow);
    // empuñadura de goma
    const grip = new THREE.Shape();
    grip.moveTo(-0.03, -0.022); grip.lineTo(-0.0075, -0.046); grip.lineTo(-0.002, -0.1); grip.quadraticCurveTo(0, -0.11, -0.012, -0.112);
    grip.lineTo(-0.036, -0.112); grip.quadraticCurveTo(-0.045, -0.11, -0.043, -0.1); grip.lineTo(-0.03, -0.022);
    const gripGeo = extrude(grip, 0.039, 0.003, 3, 12); gripGeo.rotateY(Math.PI / 2);
    add(m, gripGeo, mat('rubber'));
    // gatillo
    const trig = new THREE.Shape();
    trig.moveTo(0, 0); trig.lineTo(0.009, -0.002); trig.quadraticCurveTo(0.012, -0.014, 0.004, -0.022); trig.lineTo(-0.002, -0.02); trig.lineTo(0, 0);
    const trigGeo = extrude(trig, 0.012, 0.0015, 2, 8); trigGeo.rotateY(Math.PI / 2);
    this.trigger = add(m, trigGeo, yellow, [0, -0.006, -0.012]);
    // óptica frontal (sensor IR + láser)
    add(m, bevelCyl(0.012, 0.006, 0.0015, 32), mat('chrome', { color: 0x888888 }), [0, 0.024, -0.072], [Math.PI / 2, 0, 0]);
    add(m, cyl(0.0085, 0.0085, 0.002, 32), mat('glass', { color: 0x221111 }), [0, 0.024, -0.0752], [Math.PI / 2, 0, 0]);
    this.laserDot = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1a10, emissiveIntensity: 0 });
    add(m, cyl(0.0018, 0.0018, 0.002, 12), this.laserDot, [0, 0.008, -0.0715], [Math.PI / 2, 0, 0]);
    // LCD en la parte trasera, inclinada hacia el jugador
    this.lcdC = canvas(256, 192);
    this.lcdTex = new THREE.CanvasTexture(this.lcdC); this.lcdTex.colorSpace = THREE.SRGBColorSpace; this.lcdTex.anisotropy = 8;
    this.lcdMat = new THREE.MeshStandardMaterial({ map: this.lcdTex, emissiveMap: this.lcdTex, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.25, metalness: 0 });
    const back = new THREE.Group(); back.position.set(0, 0.024, 0.0525); back.rotation.x = -0.12; m.add(back);
    add(back, rbox(0.03, 0.026, 0.003, 0.002, 2), mat('plasticDark', { color: 0x111111 }), [0, 0.0, -0.0005]);
    add(back, new THREE.PlaneGeometry(0.026, 0.0195), this.lcdMat, [0, 0, 0.0012]);
    add(back, rbox(0.027, 0.0205, 0.0008, 0.0006, 1), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.03, clearcoat: 1 }), [0, 0, 0.0018]);
    // botones bajo la LCD
    const btn = mat('rubber', { color: 0x3a3a3a });
    for (let i = 0; i < 3; i++) add(m, rbox(0.0075, 0.004, 0.004, 0.0015, 2), i === 1 ? mat('rubber', { color: 0x8a1a14 }) : btn, [-0.0095 + i * 0.0095, 0.004, 0.0515], [-0.3, 0, 0]);
    // serigrafía lateral
    const lab = labelTex(512, 128, (g, w, h) => {
      g.fillStyle = '#e8e2d2'; g.font = 'bold 54px Arial'; g.fillText('TERMO·IR', 20, 62);
      g.font = '28px Arial'; g.fillStyle = '#b8b2a2'; g.fillText('-50 °C … 380 °C   D:S 12:1', 20, 104);
    });
    decal(m, 0.07, 0.0175, lab, [0.0232, 0.012, -0.01], [0, Math.PI / 2, 0]);
    decal(m, 0.07, 0.0175, lab, [-0.0232, 0.012, -0.01], [0, -Math.PI / 2, 0]);
    screw(m, [0.0222, -0.07, 0.024], [0, Math.PI / 2, 0]);
    screw(m, [0.0222, 0.03, 0.035], [0, Math.PI / 2, 0]);
    // tapa del compartimento de pila en la culata
    add(m, rbox(0.026, 0.004, 0.03, 0.0015, 2), dark, [0, -0.1155, 0.024]);
    this.sensor = new THREE.Object3D(); this.sensor.position.set(0, 0.024, -0.075); m.add(this.sensor);
    this.drawLCD();
  }

  drawLCD() {
    const c = this.lcdC, g = c.getContext('2d'), w = c.width, h = c.height;
    const on = this.on;
    g.fillStyle = on ? '#a9c9a0' : '#2f3a2e'; g.fillRect(0, 0, w, h);
    if (on) {
      const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
      gr.addColorStop(0, 'rgba(220,255,210,0.35)'); gr.addColorStop(1, 'rgba(0,30,0,0.35)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const ink = '#13200f';
      // segmentos "fantasma" (los apagados se ven levemente)
      g.font = 'bold 110px "Courier New", monospace'; g.textAlign = 'right';
      g.fillStyle = 'rgba(20,40,15,0.08)'; g.fillText('88.8', w - 48, 128);
      const t = this.display;
      const txt = (t < 0 ? '-' : '') + Math.abs(t).toFixed(1).replace('.', ',');
      g.fillStyle = ink; g.fillText(txt, w - 48, 128);
      g.font = 'bold 40px Arial'; g.textAlign = 'left'; g.fillText('°C', w - 50, 70);
      g.font = 'bold 22px Arial'; g.fillText('IR', 12, 30);
      g.fillText(this.glitch ? 'ERR' : 'SCAN', 50, 30);
      // batería
      g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(w - 54, 12, 38, 18); g.fillRect(w - 16, 17, 4, 8); g.fillRect(w - 50, 16, 26, 10);
      g.font = '20px Arial'; g.fillText('MÁX ' + Math.max(this.display, this.temp).toFixed(1).replace('.', ','), 12, 176);
      g.fillText('MÍN ' + Math.min(this.minSeen ?? this.display, this.display).toFixed(1).replace('.', ','), 140, 176);
      if (this.display < 0) { g.fillText('❄', 14, 110); }
      // escarcha / vaho bajo cero
      if (this.frost > 0.01) {
        g.globalAlpha = this.frost * 0.7;
        for (let i = 0; i < 60; i++) {
          const x = Math.random() * w, y = Math.random() * h, r = 6 + Math.random() * 30;
          const fg = g.createRadialGradient(x, y, 0, x, y, r); fg.addColorStop(0, 'rgba(240,250,255,0.5)'); fg.addColorStop(1, 'rgba(240,250,255,0)');
          g.fillStyle = fg; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        g.globalAlpha = 1;
      }
    }
    this.lcdTex.needsUpdate = true;
  }

  setOn(v) { super.setOn(v); this.drawLCD(); }

  update(dt) {
    const ctx = this.ctx;
    // temperatura medida (en el punto del sensor) con inercia del sensor
    this.sensor.getWorldPosition(_v);
    const real = ctx.params?.get('temp') ? +ctx.params.get('temp') : (ctx.ghost?.temperatureAt?.(_v) ?? 13.5);
    this.temp += (real - this.temp) * Math.min(1, dt * 0.8);
    if (this.on) {
      this.dispT -= dt;
      if (this.dispT <= 0) {
        this.dispT = 0.5;
        this.display = this.glitch ? -20 + Math.random() * 60 : this.temp + (Math.random() - 0.5) * 0.2;
        this.minSeen = Math.min(this.minSeen ?? this.display, this.display);
        this.frost += ((this.display < 0 ? 1 : 0) - this.frost) * 0.25;
        if (this.state === 'hand' || this.state === 'world') this.drawLCD();
        if (this.display < 0 && !this.glitch && !this.reported) { this.reported = true; ctx.bus.emit('equipment:evidence', { id: 'bajo_cero', tool: this.id }); }
      }
      this.lcdMat.emissiveIntensity = 0.9;
      this.laserDot.emissiveIntensity = 5;
    } else { this.lcdMat.emissiveIntensity = 0; this.laserDot.emissiveIntensity = 0; }
    this.trigger.rotation.x = this.on ? -0.12 : 0;

    // aliento visible del jugador bajo cero (independiente de llevar el termómetro)
    if (this.state === 'hand' || this.state === 'stored' || this.id === 'termometro') {
      this.breathT -= dt;
      if (this.breathT <= 0) {
        this.breathT = 1;
        const pp = ctx.player.eyePosition(new THREE.Vector3());
        const tp = ctx.params?.get('temp') ? +ctx.params.get('temp') : ctx.ghost?.temperatureAt?.(pp);
        if (tp !== undefined && tp !== null && tp < 0 && ctx.state === 'playing') { ctx.bus.emit('player:breath', { pos: pp, temp: tp }); this.breathT = 3.2; }
      }
    }
  }
}

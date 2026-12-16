import * as THREE from 'three';
import { Item } from '../item.js';
import { mat, rbox, add, cyl, screw, decal, bevelCyl } from '../lib/mat.js';
import { canvas, grilleTex, labelTex } from '../lib/tex.js';

const _v = new THREE.Vector3();

// Radio de onda corta: transistor de los años 70 con funda de cuero, dial con aguja y antena telescópica.
export class Radio extends Item {
  constructor(ctx) {
    super(ctx, { id: 'radio', name: 'Radio de onda corta', icon: '📻', electric: true,
      handPos: [0.17, -0.2, -0.42], handRot: [-0.2, -0.38, -0.04],
      restRot: [0, 0, 0], restY: 0.068 });
    this.needle = 0.3; this.sweepDir = 1; this.answer = null; this.answerT = 0; this.staticH = null; this.lastDraw = -1;
    this.build();
    this.makeHitbox(0.26, 0.16, 0.09);
    ctx.bus.on('player:ask', (e) => this.ask(e?.text));
    ctx.bus.on('ghost:voice', (e) => {
      if (!this.on || !e?.text) return;
      if (e.pos && this.worldPos(_v).distanceTo(e.pos) > 9) return;
      this.showAnswer(e.text, false);
    });
  }

  build() {
    const m = this.model;
    const W = 0.24, H = 0.135, D = 0.06;
    // cuerpo de baquelita color crema y funda de cuero marrón
    const shell = mat('plasticColor', { color: 0xd9cdb0 });
    add(m, rbox(W, H, D, 0.012, 4), shell);
    const leather = mat('leather', { color: 0x5b3219 });
    add(m, rbox(W + 0.006, H * 0.42, D + 0.006, 0.012, 4), leather, [0, -H * 0.29, 0]);
    // costura (puntos claros) sobre la funda
    const st = new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.8 });
    const stitchG = rbox(0.004, 0.0012, 0.0012, 0.0004, 1);
    const stitches = new THREE.InstancedMesh(stitchG, st, 58);
    const dm = new THREE.Object3D(); let k = 0;
    for (let i = 0; i < 29; i++) {
      for (const z of [D / 2 + 0.0035, -D / 2 - 0.0035]) {
        dm.position.set(-W / 2 + 0.01 + i * ((W - 0.02) / 28), -H * 0.29 + H * 0.21 - 0.004, z); dm.updateMatrix(); stitches.setMatrixAt(k++, dm.matrix);
      }
    }
    m.add(stitches);
    // asa de cuero
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-W / 2 + 0.01, H / 2 - 0.02, 0), new THREE.Vector3(-W / 2 + 0.002, H / 2 + 0.03, 0),
      new THREE.Vector3(-W / 2 + 0.05, H / 2 + 0.045, 0), new THREE.Vector3(-W / 2 + 0.06, H / 2 + 0.005, 0)]);
    const strap = add(m, new THREE.TubeGeometry(handleCurve, 24, 0.004, 8), leather);
    strap.scale.z = 2.4;
    add(m, rbox(0.012, 0.012, 0.012, 0.002, 1), mat('chrome'), [-W / 2 + 0.01, H / 2 - 0.018, 0]);
    // marco cromado frontal
    const chrome = mat('chrome');
    add(m, rbox(W - 0.012, H * 0.62, 0.004, 0.006, 3), chrome, [0, H * 0.13, D / 2]);
    // rejilla del altavoz (izquierda): tela oscura detrás + chapa perforada
    const cloth = mat('fabric', { color: 0x1c1712 });
    add(m, new THREE.PlaneGeometry(0.1, 0.07), cloth, [-0.055, H * 0.13, D / 2 + 0.0021]);
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, metalness: 1, roughness: 0.3, alphaMap: grilleTex(16), alphaTest: 0.5, side: THREE.DoubleSide });
    grilleMat.alphaMap.repeat.set(1.3, 0.9);
    add(m, new THREE.PlaneGeometry(0.1, 0.07), grilleMat, [-0.055, H * 0.13, D / 2 + 0.0035]);
    // placa con la marca bajo la rejilla
    const brand = labelTex(512, 64, (g, w, h) => {
      g.fillStyle = '#c9a04f'; g.font = 'italic bold 40px Georgia'; g.textAlign = 'center';
      g.fillText('Atlántica', w / 2, 46);
    });
    decal(m, 0.06, 0.0075, brand, [-0.055, H * 0.13 - 0.04, D / 2 + 0.0024], [0, 0, 0], { extra: { metalness: 0.8, roughness: 0.3 } });

    // ventana del dial (derecha): canvas con escala, aguja y texto
    this.dialC = canvas(512, 256);
    this.dialTex = new THREE.CanvasTexture(this.dialC);
    this.dialTex.colorSpace = THREE.SRGBColorSpace;
    this.dialTex.anisotropy = 8;
    this.dialMat = new THREE.MeshStandardMaterial({ map: this.dialTex, emissiveMap: this.dialTex, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.4 });
    add(m, new THREE.PlaneGeometry(0.096, 0.048), this.dialMat, [0.058, H * 0.19, D / 2 + 0.0024]);
    // cristal del dial (reflejos)
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.12, clearcoat: 1, metalness: 0 });
    add(m, rbox(0.098, 0.05, 0.002, 0.001, 1), glass, [0.058, H * 0.19, D / 2 + 0.0042]);
    // botones de banda bajo el dial
    for (let i = 0; i < 4; i++) {
      const b = add(m, rbox(0.016, 0.009, 0.006, 0.002, 2), i === 1 ? mat('plasticDark', { color: 0x9b1b14 }) : mat('plasticColor', { color: 0xe8e0cc }), [0.028 + i * 0.02, H * 0.13 - 0.032, D / 2 + 0.004]);
      b.position.z -= i === 1 ? 0.002 : 0;
    }
    // ruedas: volumen y sintonía (laterales superiores), moleteadas
    const knurl = mat('knurl', { color: 0x2b2b2b, metal: 0.2 });
    this.tuneKnob = add(m, bevelCyl(0.016, 0.012, 0.0015, 40), knurl, [W / 2 - 0.004, H / 2 - 0.028, 0], [0, 0, Math.PI / 2]);
    add(m, bevelCyl(0.006, 0.0125, 0.001, 24), chrome, [W / 2 + 0.001, H / 2 - 0.028, 0], [0, 0, Math.PI / 2]);
    this.volKnob = add(m, bevelCyl(0.014, 0.012, 0.0015, 40), knurl, [-W / 2 + 0.004, H / 2 - 0.05, 0], [0, 0, Math.PI / 2]);
    // antena telescópica
    const ant = new THREE.Group();
    ant.position.set(W / 2 - 0.02, H / 2, -0.015);
    ant.rotation.set(0, 0, -0.55);
    add(ant, cyl(0.007, 0.008, 0.012, 20), chrome, [0, 0.004, 0]);
    let y = 0.01;
    const segs = [[0.0035, 0.07], [0.003, 0.07], [0.0024, 0.07], [0.0018, 0.07], [0.0013, 0.06]];
    for (const [r, l] of segs) { add(ant, cyl(r, r, l, 14), chrome, [0, y + l / 2, 0]); add(ant, cyl(r + 0.0006, r + 0.0006, 0.004, 14), chrome, [0, y + l - 0.002, 0]); y += l - 0.006; }
    add(ant, new THREE.SphereGeometry(0.0032, 14, 10), chrome, [0, y + 0.002, 0]);
    m.add(ant);
    // laterales: rejilla de ventilación y tornillos atrás
    for (let i = 0; i < 6; i++) add(m, rbox(0.012, 0.002, 0.0015, 0.0006, 1), mat('plasticDark'), [W / 2 - 0.05 + 0, -0.02 + i * 0.006, -D / 2 - 0.0005]);
    screw(m, [-W / 2 + 0.015, H / 2 - 0.015, -D / 2 - 0.0002], [0, Math.PI, 0]);
    screw(m, [W / 2 - 0.015, H / 2 - 0.015, -D / 2 - 0.0002], [0, Math.PI, 0]);
    // indicador de encendido
    this.lamp = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff7a1a, emissiveIntensity: 0, roughness: 0.3 });
    add(m, new THREE.SphereGeometry(0.0026, 12, 8), this.lamp, [0.104, H * 0.13 - 0.032, D / 2 + 0.003]);
    this.drawDial(0);
  }

  drawDial(t) {
    const c = this.dialC, g = c.getContext('2d'), w = c.width, h = c.height;
    const on = this.on;
    // fondo: papel retroiluminado ámbar
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, on ? '#e9c27a' : '#8a7a5c'); bg.addColorStop(1, on ? '#c9953f' : '#6d5f45');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (on) { const rg = g.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.6); rg.addColorStop(0, 'rgba(255,240,200,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h); }
    g.fillStyle = '#2a1a0c'; g.strokeStyle = '#2a1a0c'; g.textAlign = 'center';
    // escala
    g.font = 'bold 22px Arial';
    g.fillText('OC', 30, 40); g.fillText('OM', 30, 96);
    g.lineWidth = 2;
    for (let i = 0; i <= 40; i++) {
      const x = 60 + i * 10.5;
      const big = i % 5 === 0;
      g.beginPath(); g.moveTo(x, 50); g.lineTo(x, big ? 30 : 40); g.stroke();
      g.beginPath(); g.moveTo(x, 70); g.lineTo(x, big ? 88 : 80); g.stroke();
      if (big) { g.font = '17px Arial'; g.fillText(String(6 + i / 5 * 1.5).replace('.', ','), x, 24); g.fillText(String(530 + i * 26), x, 106); }
    }
    g.font = '15px Arial'; g.fillText('MHz', w - 24, 40); g.fillText('kHz', w - 24, 96);
    // emisoras serigrafiadas
    g.font = 'italic 14px Georgia'; g.fillStyle = '#5a3a1a';
    ['Coruña', 'Lisboa', 'Madrid', 'Roma', 'Londres', 'Vigo'].forEach((s, i) => g.fillText(s, 85 + i * 72, 126));
    // texto de respuesta
    g.fillStyle = 'rgba(30,15,5,0.85)'; g.fillRect(14, 140, w - 28, 100);
    if (this.answer && this.answerT > 0) {
      const a = Math.min(1, this.answerT);
      g.fillStyle = `rgba(255,${120 + 80 * Math.random()},70,${a})`;
      g.font = 'bold 50px Courier New';
      const txt = this.answer.toUpperCase();
      g.font = txt.length > 14 ? 'bold 34px Courier New' : 'bold 50px Courier New';
      g.shadowColor = '#ff5a1a'; g.shadowBlur = 18;
      g.fillText(txt, w / 2 + (Math.random() - 0.5) * 3, 205);
      g.shadowBlur = 0;
    } else if (on) {
      // espectro de estática
      g.strokeStyle = '#ff9a40'; g.lineWidth = 2; g.beginPath();
      for (let x = 20; x < w - 20; x += 6) {
        const yy = 190 + (Math.random() - 0.5) * 50 * Math.exp(-Math.pow((x / w - this.needle) * 6, 2)) + (Math.random() - 0.5) * 8;
        if (x === 20) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
      g.fillStyle = '#ffb060'; g.font = '16px Courier New'; g.textAlign = 'left';
      g.fillText('BARRIDO ' + (6 + this.needle * 12).toFixed(2).replace('.', ',') + ' MHz', 26, 162);
      g.textAlign = 'center';
    } else {
      g.fillStyle = '#4a3420'; g.font = '18px Courier New'; g.fillText('— APAGADA —', w / 2, 198);
    }
    // aguja
    const nx = 60 + this.needle * 420;
    g.strokeStyle = '#c0140c'; g.lineWidth = 4; g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 4;
    g.beginPath(); g.moveTo(nx, 8); g.lineTo(nx, 134); g.stroke();
    g.shadowBlur = 0;
    // viñeteado
    const vg = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    this.dialTex.needsUpdate = true;
  }

  setOn(v) {
    super.setOn(v);
    if (v && !this.staticH) this.staticH = this.ctx.audio?.loop?.('radio_estatica', { pos: this.root.position, volume: 0.35 });
    if (!v && this.staticH) { this.staticH.stop?.(); this.staticH = null; }
    this.drawDial();
  }

  isDark() {
    const ctx = this.ctx;
    const room = ctx.world?.roomAt?.(this.worldPos(_v));
    if (!room) return true;
    if (ctx.world.fuseBox && ctx.world.fuseBox.on === false) return true;
    return !(room.lights || []).some((l) => l.visible && l.intensity > 0.01);
  }

  ask(text) {
    if (!this.on) return;
    if (this.state !== 'hand' && this.worldPos(_v).distanceTo(this.ctx.player.position) > 4) return;
    const r = this.ctx.ghost?.trySpiritBox?.(this.worldPos(new THREE.Vector3()), this.isDark());
    if (r) this.showAnswer(r, true);
  }

  showAnswer(text, ownSound) {
    this.answer = text; this.answerT = 3.5;
    if (ownSound) this.ctx.audio?.play('psicofonia', { pos: this.worldPos(new THREE.Vector3()), volume: 0.9 });
    this.ctx.bus.emit('equipment:evidence', { id: 'psicofonia', tool: this.id, text });
  }

  forceOn() { if (this.ctx.params?.get('respuesta')) { this.answer = this.ctx.params.get('respuesta'); this.answerT = 999; } }

  update(dt) {
    const t = this.ctx.time.elapsed;
    if (this.on) {
      if (this.answerT > 0) this.answerT -= dt;
      else {
        // barrido de frecuencias con saltos (como un spirit box)
        this.needle += this.sweepDir * dt * 0.55;
        if (this.needle > 0.97 || this.needle < 0.03) this.sweepDir *= -1;
      }
      this.tuneKnob.rotation.x = this.needle * 12;
      this.lamp.emissiveIntensity = 3 + Math.random() * (this.glitch ? 3 : 0.4);
      this.dialMat.emissiveIntensity = 0.55 + (this.glitch ? Math.random() * 0.5 : 0);
      if (this.staticH) this.staticH.setVolume?.(this.answerT > 0 ? 0.08 : 0.35 + this.glitch * 0.3);
      // redibujo a ~30 Hz
      if (t - this.lastDraw > 1 / 30 && (this.state === 'hand' || this.state === 'world')) { this.lastDraw = t; this.drawDial(); }
    } else {
      this.lamp.emissiveIntensity = 0; this.dialMat.emissiveIntensity = 0.02;
    }
    if (this.staticH && this.state === 'stored') { this.staticH.stop?.(); this.staticH = null; this.on = false; this.drawDial(); }
  }
}

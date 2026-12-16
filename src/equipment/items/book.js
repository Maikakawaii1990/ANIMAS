import * as THREE from 'three';
import { Item } from '../item.js';
import { mat, add, rbox, cyl } from '../lib/mat.js';
import { canvas, rng, fbm } from '../lib/tex.js';

const PW = 0.13, PH = 0.19;      // tamaño de página
const T = 0.012;                 // grosor de cada mitad (tapa + hojas)

const WORDS = ['VETE', 'MUERTE', 'AQUÍ', 'NON MARCHES', 'FRÍO', 'SANTA COMPAÑA', 'MORRERÁS', 'ÁNIMA', 'DÉIXAME', 'SOLA', 'NOS VEMOS', 'CASA MÍA', 'AXÚDAME', 'ARDE'];

// Libreta de ánimas: cuaderno de cuero con cinta. Abierto en el suelo, el fantasma puede escribir.
export class Book extends Item {
  constructor(ctx) {
    super(ctx, { id: 'libreta', name: 'Libreta de ánimas', icon: '📓',
      handPos: [0.16, -0.19, -0.36], handRot: [1.05, -0.35, 0.12],
      restRot: [0, 0, 0], restY: 0.0005, faceOnPlace: true });
    this.open = 0; this.writeT = 0; this.written = false;
    this.tableYaw = 0;
    this.build();
    this.makeHitbox(0.28, 0.04, 0.2, [0, 0.015, 0]);
  }

  build() {
    const m = this.model;
    const leather = mat('leather', { color: 0x3d2414 });
    const paper = mat('paper', { color: 0xe9dfc8 });
    this.pageC = [this.makePage(true), this.makePage(false)];
    this.pageTex = this.pageC.map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
    const pageMat = this.pageTex.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 }));
    // página ligeramente curvada (el lomo hunde la hoja)
    const pageGeo = (side) => {
      const g = new THREE.PlaneGeometry(PW, PH, 16, 1);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + PW / 2;                  // 0 en el lomo → PW en el borde
        const u = x / PW;
        p.setY(i, Math.sin(Math.min(1, u * 3) * Math.PI / 2) * 0.004 - 0.003 * (1 - Math.min(1, u * 3)));
        p.setX(i, side * x);
      }
      g.computeVertexNormals();
      if (side < 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
      return g;
    };
    // mitad derecha (fija)
    const right = new THREE.Group(); m.add(right);
    add(right, rbox(PW + 0.006, 0.004, PH + 0.008, 0.0015, 2), leather, [PW / 2 + 0.002, 0.002, 0]);
    add(right, rbox(PW - 0.002, T - 0.005, PH - 0.002, 0.001, 1), paper, [PW / 2, 0.004 + (T - 0.005) / 2, 0]);
    add(right, pageGeo(1), pageMat[1], [0, T - 0.0005, 0]);
    // mitad izquierda (gira sobre el lomo): pivote a la altura del bloque
    this.left = new THREE.Group(); this.left.position.set(0, T, 0); m.add(this.left);
    add(this.left, rbox(PW + 0.006, 0.004, PH + 0.008, 0.0015, 2), leather, [-PW / 2 - 0.002, -T + 0.002, 0]);
    add(this.left, rbox(PW - 0.002, T - 0.005, PH - 0.002, 0.001, 1), paper, [-PW / 2, -T + 0.004 + (T - 0.005) / 2, 0]);
    add(this.left, pageGeo(-1), pageMat[0], [0, -0.0005, 0]);
    // tapa exterior: grabado en seco "ÁNIMAS" y cruz, visible al cerrarlo
    const coverC = canvas(256, 384); const g = coverC.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 384);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(18, 18, 220, 348); g.lineWidth = 1.5; g.strokeRect(26, 26, 204, 332);
    g.fillStyle = '#fff'; g.font = 'bold 30px Georgia'; g.textAlign = 'center'; g.fillText('ÁNIMAS', 128, 120);
    g.fillRect(124, 160, 8, 90); g.fillRect(98, 185, 60, 8);
    g.font = 'italic 16px Georgia'; g.fillText('Libro de rexistro', 128, 300);
    const coverT = new THREE.CanvasTexture(coverC);
    const emb = new THREE.MeshPhysicalMaterial({ color: 0x9a7a40, metalness: 0.9, roughness: 0.35, alphaMap: coverT, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    add(this.left, new THREE.PlaneGeometry(PW * 0.95, PH * 0.95), emb, [-PW / 2 - 0.002, -T - 0.00005, 0], [Math.PI / 2, 0, Math.PI]);
    // lomo redondeado
    add(m, cyl(T * 0.55, T * 0.55, PH + 0.008, 16, false), leather, [0, T * 0.5, 0], [Math.PI / 2, 0, 0], [1, 1, 1]);
    // cinta marcapáginas roja
    const rib = new THREE.CatmullRomCurve3([new THREE.Vector3(0, T + 0.001, -PH / 2 + 0.01), new THREE.Vector3(0.006, T + 0.0015, 0), new THREE.Vector3(0.004, T + 0.001, PH / 2), new THREE.Vector3(0.012, 0.004, PH / 2 + 0.03)]);
    const ribbon = add(m, new THREE.TubeGeometry(rib, 24, 0.0018, 4), mat('fabric', { color: 0x7a1010 }));
    ribbon.scale.set(1, 0.3, 1);
    // goma elástica de cierre
    this.band = add(m, rbox(0.006, 0.001, PH + 0.012, 0.0004, 1), mat('rubber', { color: 0x1a1a1a }), [PW - 0.012, 0.0005, 0]);
    // lápiz
    const pencil = new THREE.Group();
    add(pencil, cyl(0.0035, 0.0035, 0.15, 6), mat('plasticColor', { color: 0x1c3a28 }));
    add(pencil, cyl(0.0035, 0.0006, 0.018, 6), mat('wood', { color: 0xd8b48a }), [0, 0.084, 0]);
    add(pencil, cyl(0.0006, 0.0001, 0.003, 6), mat('plasticDark'), [0, 0.0945, 0]);
    add(pencil, cyl(0.0037, 0.0037, 0.008, 12), mat('brass'), [0, -0.077, 0]);
    add(pencil, cyl(0.0034, 0.0034, 0.007, 12), mat('rubber', { color: 0xc06070 }), [0, -0.084, 0]);
    pencil.position.set(PW * 0.6, T + 0.004, 0.01); pencil.rotation.set(Math.PI / 2, 0, 0.35);
    this.pencil = pencil;
    m.add(pencil);
    this.setOpen(0);
  }

  makePage(left) {
    const W = 512, H = 748;
    const c = canvas(W, H); const g = c.getContext('2d');
    // papel envejecido con manchas
    g.fillStyle = '#efe5cc'; g.fillRect(0, 0, W, H);
    const n = fbm(128, 188, left ? 3 : 9, 32, 4);
    const img = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = n[((y >> 2) % 188) * 128 + (x >> 2)];
      const i = (y * W + x) * 4;
      const edge = Math.min(x, W - x, y, H - y) / 40;
      const k = (0.9 + v * 0.14) * (0.86 + 0.14 * Math.min(1, edge));
      img.data[i] *= k; img.data[i + 1] *= k * 0.99; img.data[i + 2] *= k * 0.94;
    }
    g.putImageData(img, 0, 0);
    // pautado
    g.strokeStyle = 'rgba(80,110,150,0.35)'; g.lineWidth = 1.5;
    for (let y = 110; y < H - 30; y += 30) { g.beginPath(); g.moveTo(24, y); g.lineTo(W - 24, y); g.stroke(); }
    g.strokeStyle = 'rgba(170,40,40,0.4)'; g.beginPath(); g.moveTo(left ? W - 60 : 60, 20); g.lineTo(left ? W - 60 : 60, H - 20); g.stroke();
    if (left) {
      g.fillStyle = '#26314a'; g.font = 'italic 34px Georgia'; g.fillText('Pazo de Valdeorras', 30, 70);
      g.font = 'italic 22px Georgia';
      const notes = ['Noite do 2 de novembro.', 'Choiva. Frío na escaleira.', 'Os veciños falan dunha', 'muller que non marchou...', '', 'Deixar a libreta aberta', 'na estancia máis fría.', '', '— Non tocar o espello.'];
      notes.forEach((t, i) => g.fillText(t, 30, 104 + i * 30));
      // mancha de café
      g.strokeStyle = 'rgba(120,80,30,0.25)'; g.lineWidth = 6; g.beginPath(); g.arc(380, 600, 60, 0.3, 5.9); g.stroke();
    } else {
      g.fillStyle = 'rgba(38,49,74,0.6)'; g.font = 'italic 20px Georgia'; g.fillText('nº 13', W - 90, 50);
    }
    return c;
  }

  // Garabatos del fantasma: trazos temblorosos y palabras escritas con fuerza
  writeGhost(seed = Math.random() * 1e6) {
    const r = rng(seed | 0);
    const c = this.pageC[1], g = c.getContext('2d'), W = c.width, H = c.height;
    g.save();
    g.strokeStyle = 'rgba(25,12,10,0.88)'; g.fillStyle = 'rgba(25,12,10,0.9)'; g.lineCap = 'round'; g.lineJoin = 'round';
    const kind = Math.floor(r() * 3);
    const shaky = (pts, w) => {
      g.lineWidth = w; g.beginPath();
      pts.forEach(([x, y], i) => { const jx = x + (r() - 0.5) * 4, jy = y + (r() - 0.5) * 4; if (i) g.lineTo(jx, jy); else g.moveTo(jx, jy); });
      g.stroke();
    };
    // garabato caótico de fondo
    for (let s = 0; s < 4; s++) {
      const pts = []; let x = 80 + r() * 350, y = 150 + r() * 450;
      for (let i = 0; i < 40; i++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 50; pts.push([Math.max(30, Math.min(W - 30, x)), Math.max(30, Math.min(H - 30, y))]); }
      shaky(pts, 1.5 + r() * 2.5);
    }
    if (kind === 0) {
      // palabras inclinadas
      const word = WORDS[Math.floor(r() * WORDS.length)];
      g.translate(W / 2, H / 2); g.rotate((r() - 0.5) * 0.6);
      g.font = `bold ${word.length > 8 ? 56 : 86}px "Times New Roman"`; g.textAlign = 'center';
      for (let k = 0; k < 3; k++) g.fillText(word, (r() - 0.5) * 5, (r() - 0.5) * 5);
      g.font = 'bold 40px "Times New Roman"';
      g.fillText(WORDS[Math.floor(r() * WORDS.length)], 20 + (r() - 0.5) * 40, 140);
    } else if (kind === 1) {
      // figura: círculo con cruces y un rostro
      const cx = W / 2 + (r() - 0.5) * 60, cy = H / 2;
      const ring = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; ring.push([cx + Math.cos(a) * 150, cy + Math.sin(a) * 170]); }
      shaky(ring, 4);
      shaky([[cx - 40, cy - 40], [cx - 20, cy - 30]], 6); shaky([[cx + 20, cy - 30], [cx + 40, cy - 40]], 6);
      const mouth = []; for (let i = 0; i <= 12; i++) mouth.push([cx - 50 + i * 8.3, cy + 60 + Math.sin(i) * 8]); shaky(mouth, 5);
      for (let i = 0; i < 5; i++) { const a = r() * 6.28, x = cx + Math.cos(a) * 210, y = cy + Math.sin(a) * 230; shaky([[x - 15, y], [x + 15, y]], 4); shaky([[x, y - 20], [x, y + 25]], 4); }
    } else {
      // figura de palo y palabra
      const cx = W / 2, cy = H / 2 - 40;
      const head = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 6.28; head.push([cx + Math.cos(a) * 34, cy - 120 + Math.sin(a) * 40]); }
      shaky(head, 4); shaky([[cx, cy - 80], [cx, cy + 60]], 5); shaky([[cx - 70, cy - 30], [cx, cy - 50], [cx + 70, cy - 20]], 5);
      shaky([[cx - 50, cy + 170], [cx, cy + 60], [cx + 50, cy + 170]], 5);
      g.font = 'bold 58px "Times New Roman"'; g.textAlign = 'center';
      g.fillText(WORDS[Math.floor(r() * WORDS.length)], cx, H - 90);
    }
    // borrón de tinta
    g.restore();
    g.fillStyle = 'rgba(20,10,8,0.6)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(60 + r() * 400, 120 + r() * 560, 3 + r() * 9, 0, 7); g.fill(); }
    this.pageTex[1].needsUpdate = true;
    this.written = true;
  }

  setOpen(k) {
    this.open = k;
    this.left.rotation.z = -Math.PI * (1 - k) - k * 0.04;
    this.band.visible = k < 0.05;
    this.pencil.visible = k > 0.95;
  }

  onPlaced() { this.writeT = 3; }
  resetItem() { this.pageC[1] = this.makePage(false); this.pageTex[1].image = this.pageC[1]; this.pageTex[1].needsUpdate = true; this.written = false; }
  forceOn() { if (this.ctx.params?.get('escrito')) this.writeGhost(+this.ctx.params.get('escrito')); if (this.ctx.params?.get('abierta')) this.targetOpen = 1; }

  update(dt) {
    const target = this.targetOpen ?? (this.state === 'world' || this.state === 'table' ? 1 : 0);
    const k = this.open + (target - this.open) * Math.min(1, dt * 5);
    if (Math.abs(k - this.open) > 1e-4) this.setOpen(k);
    if (this.state === 'world' && !this.written) {
      this.writeT -= dt;
      if (this.writeT <= 0) {
        this.writeT = 3 + Math.random() * 2;
        if (this.ctx.ghost?.tryWrite?.(this.root)) {
          this.writeGhost();
          this.ctx.audio?.play('susurro', { pos: this.root.position, volume: 0.3 });
          this.ctx.bus.emit('equipment:evidence', { id: 'escritura', tool: this.id, pos: this.root.position.clone() });
        }
      }
    }
  }
}

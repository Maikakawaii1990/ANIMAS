import * as THREE from 'three';

// Huellas UV (manos y pies) y fuegos fatuos (orbes) — texturas por canvas.
let handTex = null, footTex = null, orbTex = null;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Mancha con borde irregular, como de grasa/ceniza que fluoresce bajo UV
function blot(g, x, y, rx, ry, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * 0.3;
    g.globalAlpha = 0.18 + Math.random() * 0.2;
    g.beginPath(); g.ellipse(Math.cos(a) * rx * d, Math.sin(a) * ry * d, rx * (0.7 + Math.random() * 0.4), ry * (0.7 + Math.random() * 0.4), 0, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
function speckle(g, w, h) {
  // "poros" y crestas: borra puntitos para que parezca piel impresa, no un dibujo
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i++) { g.globalAlpha = Math.random() * 0.7; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

export function getHandTex() {
  if (handTex) return handTex;
  handTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e8fff0';
    blot(g, 128, 160, 44, 52);
    const fingers = [[-46, -10, 0.5, 46], [-22, -58, 0.12, 62], [4, -66, 0, 68], [28, -58, -0.1, 62], [48, -36, -0.3, 48]];
    for (const [dx, dy, rot, len] of fingers) {
      for (let k = 0; k < 3; k++) blot(g, 128 + dx + Math.sin(rot) * k * len / 3 * -1, 120 + dy * 0.5 - k * len / 3 * Math.cos(rot) + 10, 9, 11, rot);
    }
    speckle(g, w, h);
  });
  return handTex;
}
export function getFootTex() {
  if (footTex) return footTex;
  footTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#e8fff0';
    blot(g, 64, 190, 28, 40); blot(g, 60, 110, 30, 42);
    [[38, 48, 11], [56, 40, 9], [72, 42, 8], [86, 48, 7], [97, 58, 6]].forEach(([x, y, r]) => blot(g, x, y, r, r * 1.2));
    speckle(g, w, h);
  });
  return footTex;
}
export function getOrbTex() {
  if (orbTex) return orbTex;
  orbTex = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(220,240,255,0.85)');
    gr.addColorStop(0.45, 'rgba(140,190,255,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  return orbTex;
}

export function createDecals(scene, max = 40) {
  const group = new THREE.Group(); group.name = 'huellas_uv'; scene.add(group);
  const geoH = new THREE.PlaneGeometry(0.15, 0.15), geoF = new THREE.PlaneGeometry(0.11, 0.24);
  const list = [];
  function add(kind, pos, normal) {
    const mat = new THREE.MeshBasicMaterial({ map: kind === 'pie' ? getFootTex() : getHandTex(), color: 0xb8ffd8, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false });
    const m = new THREE.Mesh(kind === 'pie' ? geoF : geoH, mat);
    m.position.copy(pos).addScaledVector(normal, 0.006);
    m.lookAt(pos.clone().add(normal));
    m.rotateZ((Math.random() - 0.5) * 0.8);
    m.userData.uvOnly = true; m.userData.kind = kind; m.userData.t = performance.now();
    m.visible = false; m.renderOrder = 2;
    group.add(m); list.push(m);
    while (list.length > max) { const o = list.shift(); group.remove(o); o.material.dispose(); }
    return m;
  }
  function clear() { for (const o of list) { group.remove(o); o.material.dispose(); } list.length = 0; }
  return { group, list, add, clear };
}

export function createOrbs(scene, n = 3) {
  const group = new THREE.Group(); group.name = 'orbes'; scene.add(group);
  const mat = new THREE.SpriteMaterial({ map: getOrbTex(), color: 0xdfefff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const orbs = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(mat); s.scale.setScalar(0.06 + Math.random() * 0.04);
    s.layers.set(2); group.add(s);
    orbs.push({ s, seed: Math.random() * 100, base: new THREE.Vector3(), life: 0 });
  }
  group.visible = false;
  return { group, orbs };
}

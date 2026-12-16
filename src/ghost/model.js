import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm3, noise3 } from './noise.js';
import { makeGhostMaterial, ensureAttrs } from './material.js';
import { linenTex, woolTex, coatTex, skinTex, hairTex, greyHairTex, sackTex } from './textures.js';

// ─────────────────────────────────────────────────────────────────────────────
// Modelos procedurales del fantasma. Variantes:
//  dama        mujer alta y demacrada, camisón de lino empapado, pelo negro mojado sobre la cara, pies colgando
//  meiga       anciana con manto de lana sobre la cabeza, pelo gris, boca abierta
//  encapuchado figura de hábito con capucha y cirio (Santa Compaña / Güestia / Nuberu)
//  viejo       viejo encorvado de brazos larguísimos con gabán y (opcional) saco
//  trasno      criatura pequeña, encorvada, de gorro rojo y sonrisa
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (dx, dy, sx, sy) => Math.exp(-((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));

function setColors(geo, fn) {
  const pos = geo.attributes.position, n = pos.count, c = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); const k = fn ? fn(v, i) : 1; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
function finish(geo, opt = {}) {
  geo.computeVertexNormals();
  if (!geo.attributes.color) setColors(geo, opt.ao);
  ensureAttrs(geo, opt.sway, opt.fray);
  return geo;
}

// ── extremidad afilada que cuelga desde el origen hacia -Y, con nudillos/huesos por ruido
function limbGeo(len, r0, r1, seed = 0, bony = 0.25, radial = 14, hseg = 10) {
  const g = new THREE.CylinderGeometry(1, 1, len, radial, hseg, true);
  g.translate(0, -len / 2, 0);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = -v.y / len;                     // 0 arriba, 1 abajo
    let r = THREE.MathUtils.lerp(r0, r1, t);
    // ensanchamientos de articulación en los extremos y tendones
    r *= 1 + 0.18 * Math.exp(-Math.pow((t - 0.04) / 0.08, 2)) + 0.14 * Math.exp(-Math.pow((t - 0.95) / 0.07, 2));
    const a = Math.atan2(v.z, v.x);
    r *= 1 + bony * 0.25 * fbm3(Math.cos(a) * 1.2 + seed, Math.sin(a) * 1.2, t * 4, 3) + 0.04 * Math.sin(a * 2);
    p.setXYZ(i, Math.cos(a) * r, v.y, Math.sin(a) * r * 0.88);
  }
  return g;
}

// ── mano huesuda de dedos largos (muñeca en el origen, colgando hacia -Y; palma mirando a +X)
function handGeo(scale = 1, curl = 0.3, seed = 0) {
  const parts = [];
  const palm = new THREE.SphereGeometry(1, 16, 12);
  {
    const p = palm.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const y = v.y;
      p.setXYZ(i, v.x * 0.016 * (1 - 0.25 * Math.max(0, y)), (y - 1) * 0.046, v.z * 0.04 * (1 + 0.12 * (-y)));
    }
  }
  parts.push(palm);
  const fingers = [
    { z: -0.027, len: [0.046, 0.032, 0.026], spread: -0.12 },
    { z: -0.009, len: [0.052, 0.036, 0.028], spread: -0.04 },
    { z: 0.009, len: [0.05, 0.034, 0.027], spread: 0.03 },
    { z: 0.026, len: [0.04, 0.027, 0.022], spread: 0.12 },
  ];
  const m = new THREE.Matrix4(), tmp = new THREE.Matrix4();
  fingers.forEach((f, fi) => {
    m.makeTranslation(0, -0.088, f.z).multiply(tmp.makeRotationX(f.spread));
    f.len.forEach((L, si) => {
      const c = curl * (0.6 + 0.5 * si) + 0.12 * noise3(fi * 3.1 + seed, si, 0.5);
      m.multiply(tmp.makeRotationZ(c));
      const r = 0.0072 - si * 0.0011;
      const seg = limbGeo(L, r, r * 0.85, fi * 7 + si + seed, 0.6, 7, 3);
      seg.applyMatrix4(m); parts.push(seg);
      const k = new THREE.SphereGeometry(r * 1.18, 8, 6); k.applyMatrix4(m); parts.push(k);
      m.multiply(tmp.makeTranslation(0, -L, 0));
    });
    // uña
    const nail = new THREE.SphereGeometry(0.0048, 6, 4); nail.scale(0.7, 1.5, 1); nail.applyMatrix4(m.multiply(tmp.makeTranslation(0.002, 0.004, 0)));
    parts.push(nail);
  });
  // pulgar
  m.makeTranslation(0.006, -0.03, -0.034).multiply(tmp.makeRotationX(-0.75)).multiply(tmp.makeRotationZ(0.3));
  [0.036, 0.028].forEach((L, si) => {
    const seg = limbGeo(L, 0.0078 - si * 0.001, 0.0068 - si * 0.001, 40 + si + seed, 0.5, 7, 3); seg.applyMatrix4(m); parts.push(seg);
    const k = new THREE.SphereGeometry(0.0085, 8, 6); k.applyMatrix4(m); parts.push(k);
    m.multiply(tmp.makeTranslation(0, -L, 0)).multiply(tmp.makeRotationZ(curl * 0.8));
  });
  const all = parts.map((g) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; });
  const g = mergeGeometries(all);
  g.scale(scale, scale, scale);
  // uv planar para la piel
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i) * 6 + 0.5; uv[i * 2 + 1] = p.getY(i) * 6; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ── pie colgante (tobillo en el origen; dedos hacia +Z y abajo)
function footGeo(s = 1) {
  const g = new THREE.SphereGeometry(1, 18, 12);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = (v.z + 1) / 2; // 0 talón, 1 dedos
    const w = 0.03 * (0.8 + 0.4 * t) * (1 - 0.3 * Math.pow(t, 6));
    const h = 0.032 * (1 - 0.65 * t);
    p.setXYZ(i, v.x * w, v.y * h - 0.035 + t * 0.012 + Math.max(0, -v.y) * 0.006, -0.03 + t * 0.2 + fbm3(v.x * 3, v.y * 3, v.z * 3, 2) * 0.004);
  }
  g.scale(s, s, s);
  return g;
}

// ── cabeza esculpida: elipsoide con cuencas profundas, pómulos marcados, mejillas hundidas, boca abierta
function headGeo(o = {}) {
  const A = o.a ?? 0.074, B = o.b ?? 0.102, C = o.c ?? 0.09;
  const g = new THREE.SphereGeometry(1, 72, 56);
  g.rotateY(-Math.PI / 2); // costura atrás
  const p = g.attributes.position, n = p.count, v = new THREE.Vector3();
  const ao = new Float32Array(n);
  const mouthW = o.mouthW ?? 0.016, mouthH = o.mouthH ?? 0.017, mouthD = o.mouthD ?? 0.03, mouthY = o.mouthY ?? -0.058;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i);
    const ux = v.x, uy = v.y, uz = v.z;
    let x = ux * A, y = uy * B, z = uz * C;
    // cráneo y mandíbula
    if (uy > 0) { x *= 1 + 0.06 * uy; z *= 1 + 0.05 * uy; }
    else { const k = -uy; x *= 1 - 0.38 * k * k * (o.jaw ?? 1); y *= 1 + 0.2 * k * (o.longJaw ?? 1); z *= 1 - 0.1 * k; }
    if (uz < 0) z *= 1.08;
    const front = ss(0.15, 0.75, uz);
    let dz = 0, dark = 0;
    // sienes hundidas
    dz -= 0;
    x -= Math.sign(x) * 0.007 * gauss(Math.abs(x) - 0.07, y - 0.025, 0.02, 0.025) * ss(-0.3, 0.3, uz);
    // cuencas de los ojos
    for (const sx of [-1, 1]) {
      const e = gauss(x - sx * 0.029, y - 0.012, 0.0175, 0.0135);
      dz -= e * (o.socket ?? 0.024); dark += e * 1.25;
      // arco superciliar
      dz += 0.006 * gauss(x - sx * 0.03, y - 0.032, 0.024, 0.006);
      // pómulo
      dz += 0.006 * gauss(x - sx * 0.05, y + 0.012, 0.014, 0.012);
      // mejilla chupada
      const ch = gauss(x - sx * 0.045, y + 0.045, 0.016, 0.02);
      dz -= ch * (o.gaunt ?? 0.016); dark += ch * 0.35;
      x -= sx * ch * 0.006;
    }
    // nariz afilada
    const nr = Math.exp(-Math.pow(x / 0.0085, 2)) * ss(0.02, -0.005, y) * ss(-0.042, -0.02, y);
    dz += nr * (0.018 + 0.006 * ss(0.0, -0.03, y));
    for (const sx of [-1, 1]) { const ns = gauss(x - sx * 0.0075, y + 0.035, 0.004, 0.003); dz -= ns * 0.006; dark += ns * 0.8; }
    // boca abierta, desencajada
    const mo = gauss(x, y - mouthY, mouthW, mouthH);
    dz -= mo * mouthD; dark += mo * 1.6;
    // labios finos alrededor
    dz += 0.003 * gauss(x, y - mouthY, mouthW * 1.5, mouthH * 1.5) * (1 - mo);
    // barbilla
    dz += 0.004 * gauss(x, y + 0.098, 0.014, 0.01);
    z += dz * front;
    // irregularidad
    const nn = fbm3(x * 40, y * 40, z * 40, 3) * 0.0016 + (o.wrinkle ?? 0) * Math.sin(y * 900 + fbm3(x * 30, y * 30, 1, 2) * 6) * 0.0005;
    p.setXYZ(i, x + ux * nn, y + uy * nn, z + uz * nn);
    ao[i] = Math.max(0.03, 1 - Math.min(1, dark * front) * 0.97) * (uy < -0.6 ? 0.75 : 1);
  }
  setColors(g, (_, i) => ao[i]);
  g.computeVertexNormals();
  ensureAttrs(g);
  return g;
}

// ── mechones mojados: cintas agrupadas que caen sobre el cráneo/cara
function hairGeo(o) {
  const { count = 60, len = [0.45, 0.75], A = 0.078, B = 0.106, C = 0.094, center = new THREE.Vector3(0, 0, 0),
    width = 0.018, region = () => true, seed = 1, frontFall = true, stiff = 0.0, perClump = 4, segs = 26 } = o;
  const pos = [], uvs = [], sway = [], idx = [];
  let vi = 0;
  let s = seed * 9301;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const inside = (q) => {
    const d = new THREE.Vector3((q.x - center.x) / (A * 1.12), (q.y - center.y) / (B * 1.12), (q.z - center.z) / (C * 1.12));
    return d.length();
  };
  const dir = new THREE.Vector3(), q = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(), tmp = new THREE.Vector3();
  let made = 0, guard = 0;
  while (made < count && guard++ < count * 40) {
    const th = rnd() * TAU, ph = Math.acos(1 - rnd() * 1.25); // casquete superior
    const ux = Math.sin(ph) * Math.sin(th), uy = Math.cos(ph), uz = Math.sin(ph) * Math.cos(th);
    if (!region(ux, uy, uz)) continue;
    made++;
    const root = new THREE.Vector3(center.x + ux * A * 1.04, center.y + uy * B * 1.04, center.z + uz * C * 1.04);
    const L = len[0] + rnd() * (len[1] - len[0]);
    const clumpOff = [];
    for (let k = 0; k < perClump; k++) clumpOff.push(new THREE.Vector3((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.01, (rnd() - 0.5) * 0.03));
    // trayectoria central de la mecha
    const path = [];
    q.copy(root);
    out.set(ux, uy * 0.3, uz).normalize();
    dir.set(ux * 0.5, -0.2, uz * 0.5);
    if (frontFall && uz > 0.35) dir.set(ux * 0.2, -0.6, uz * 0.9);
    dir.normalize();
    const stepL = L / segs;
    for (let i = 0; i <= segs; i++) {
      path.push(q.clone());
      dir.y -= 0.22 * (1 - stiff); dir.x += (rnd() - 0.5) * 0.08; dir.z += (rnd() - 0.5) * 0.08; dir.normalize();
      q.addScaledVector(dir, stepL);
      // fuera del cráneo
      const d = inside(q);
      if (d < 1) { tmp.copy(q).sub(center); tmp.x /= A; tmp.y /= B; tmp.z /= C; tmp.normalize(); q.set(center.x + tmp.x * A * 1.12, center.y + tmp.y * B * 1.12, center.z + tmp.z * C * 1.12); }
      // debajo de la cabeza: cae casi vertical, pegado al cuerpo por la humedad
      if (q.y < center.y - B * 0.9) { const k = Math.min(1, (center.y - B * 0.9 - q.y) * 8); q.x *= 1 - 0.02 * k; }
    }
    for (let k = 0; k < perClump; k++) {
      const off = clumpOff[k];
      const w0 = width * (0.6 + rnd() * 0.6);
      const base = vi;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = path[i], b = path[Math.min(segs, i + 1)], c = path[Math.max(0, i - 1)];
        dir.copy(b).sub(c).normalize();
        out.copy(a).sub(center).normalize();
        side.crossVectors(dir, out).normalize();
        const conv = 1 - 0.75 * Math.pow(t, 0.7); // mojado: puntas que se juntan
        const w = w0 * (1 - 0.8 * Math.pow(t, 1.5));
        const cx = a.x + off.x * conv + out.x * 0.002 * k, cy = a.y + off.y * conv, cz = a.z + off.z * conv + out.z * 0.002 * k;
        pos.push(cx - side.x * w, cy - side.y * w, cz - side.z * w, cx + side.x * w, cy + side.y * w, cz + side.z * w);
        uvs.push(0, t * 3, 1, t * 3);
        const sw = Math.pow(t, 1.4) * 0.9;
        sway.push(sw, sw);
        if (i < segs) { const j = base + i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
      }
      vi += (segs + 1) * 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  setColors(g, (v) => 1);
  const geo = ensureAttrs(g);
  geo.attributes.aSway.array.set(sway);
  return geo;
}

// ── tela de revolución: perfil [[r,y],...] de abajo arriba, con pliegues por ruido; escala elíptica
function clothLathe(profile, o = {}) {
  const radial = o.radial ?? 72, sub = o.sub ?? 4;
  // densifica el perfil
  const pts = [];
  for (let i = 0; i < profile.length - 1; i++) {
    for (let k = 0; k < sub; k++) {
      const t = k / sub; const a = profile[i], b = profile[i + 1];
      pts.push(new THREE.Vector2(THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t)));
    }
  }
  const last = profile[profile.length - 1]; pts.push(new THREE.Vector2(last[0], last[1]));
  const g = new THREE.LatheGeometry(pts, radial);
  const p = g.attributes.position, v = new THREE.Vector3();
  const y0 = profile[0][1], y1 = last[1];
  const hemNoise = o.hemNoise ?? 0.06, folds = o.folds ?? 1, sx = o.sx ?? 1.15, sz = o.sz ?? 0.82, seed = o.seed ?? 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.x, v.z);
    const ca = Math.cos(a), sa = Math.sin(a);
    const h = (v.y - y0) / (y1 - y0); // 0 bajo, 1 arriba
    let r = Math.hypot(v.x, v.z);
    const low = Math.pow(1 - h, 1.3);
    const fold = fbm3(ca * 1.6 + seed, sa * 1.6, v.y * 1.4, 4) * 0.55 + Math.sin(a * 11 + fbm3(ca, sa, v.y * 2 + seed, 2) * 5) * 0.25 + Math.sin(a * 23 + v.y * 3) * 0.08;
    r *= 1 + fold * folds * (0.05 + 0.22 * low);
    // arrugas horizontales finas en zonas altas (tela mojada que se pega)
    r *= 1 + 0.012 * Math.sin(v.y * 90 + fbm3(ca * 3, sa * 3, v.y, 2) * 8) * (1 - low);
    let y = v.y;
    if (h < 0.12) y += fbm3(ca * 2.2 + seed, sa * 2.2, 3.3, 3) * hemNoise * (1 - h / 0.12);
    // sombra sobre la línea de hombros: más ancha en X
    const shx = sx * (1 + (o.shoulderBoost ?? 0.22) * ss(0.82, 0.97, h));
    p.setXYZ(i, sa * r * shx, y, ca * r * sz + (o.front ?? 0) * ss(0.5, 0.9, h) * Math.max(0, ca));
  }
  g.computeVertexNormals();
  const yr = y1 - y0;
  setColors(g, (q) => 0.55 + 0.45 * ss(y0, y0 + yr * 0.12, q.y));
  return ensureAttrs(g,
    (q) => Math.pow(Math.max(0, 1 - (q.y - y0) / yr), 1.6) * (o.sway ?? 1),
    (q) => (q.y < y0 + (o.frayH ?? 0.09) ? 1 - (q.y - y0 + hemNoise) / ((o.frayH ?? 0.09) + hemNoise) : 0));
}

// ── manga: tubo tela desde el hombro, abierto, con puño deshilachado
function sleeveGeo(len, r0, r1, seed) {
  const g = new THREE.CylinderGeometry(1, 1, len, 22, 14, true);
  g.translate(0, -len / 2, 0);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = -v.y / len, a = Math.atan2(v.z, v.x);
    let r = THREE.MathUtils.lerp(r0, r1, Math.pow(t, 1.4));
    r *= 1 + fbm3(Math.cos(a) + seed, Math.sin(a), t * 3, 3) * 0.35 + 0.05 * Math.sin(a * 7 + t * 4);
    let y = v.y + fbm3(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 5, 2) * 0.05 * ss(0.8, 1, t);
    p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
  }
  g.computeVertexNormals();
  setColors(g, (q) => 0.6 + 0.4 * ss(-len, -len * 0.7, q.y) * 0 + 0.4);
  return ensureAttrs(g, (q) => Math.pow(-q.y / len, 2) * 0.5, (q) => (-q.y > len * 0.86 ? (-q.y - len * 0.86) / (len * 0.14) * 0.9 : 0));
}

// ── capucha: casquete abierto por delante, con pico trasero y pliegues
function hoodGeo() {
  const g = new THREE.SphereGeometry(1, 56, 40, Math.PI * 0.5 + 0.95, TAU - 1.9, 0, Math.PI * 0.82);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let x = v.x * 0.15, y = v.y * 0.2, z = v.z * 0.165;
    // pico trasero y caída hacia atrás
    if (v.z < 0 && v.y > 0) { z -= Math.pow(v.y, 3) * Math.pow(-v.z, 1.5) * 0.09; y += Math.pow(v.y, 2) * 0.025; }
    // el borde frontal sobresale y cae
    const fr = ss(0.3, 0.9, v.z);
    z += fr * 0.05; y -= fr * 0.012;
    // los lados bajan hasta los hombros abriéndose
    if (v.y < 0) { const k = -v.y; x *= 1 + k * 0.7; z *= 1 + k * 0.25; y -= k * 0.05; }
    const a = Math.atan2(v.x, v.z);
    const fold = fbm3(Math.cos(a) * 2, Math.sin(a) * 2, v.y * 2, 3) * 0.12 + Math.sin(a * 9 + v.y * 3) * 0.03;
    x *= 1 + fold; z *= 1 + fold * 0.7;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  setColors(g, (q) => 0.25 + 0.75 * ss(0.0, 0.2, -q.z + 0.12) * ss(-0.3, 0.1, q.y));
  return ensureAttrs(g, (q) => Math.max(0, -q.y) * 0.25 + 0.05);
}

function capGeo() {
  // gorro frigio rojo del trasgu, caído hacia delante
  const pts = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector2(0.088 * Math.pow(1 - t, 0.8) + 0.004, t * 0.2)); }
  const g = new THREE.LatheGeometry(pts, 32);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = v.y / 0.2;
    const bend = Math.pow(t, 2) * 0.13;
    const a = Math.atan2(v.x, v.z);
    const r = 1 + fbm3(Math.cos(a) * 2, Math.sin(a) * 2, t * 3, 3) * 0.12;
    p.setXYZ(i, v.x * r, v.y - Math.pow(t, 3) * 0.08, v.z * r + bend);
  }
  g.computeVertexNormals();
  setColors(g, (q) => 0.7 + 0.3 * ss(0, 0.05, q.y));
  return ensureAttrs(g, (q) => Math.pow(q.y / 0.2, 2) * 0.3, (q) => (q.y < 0.012 ? 0.6 : 0));
}

function sackGeo() {
  const g = new THREE.SphereGeometry(1, 40, 32);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = (v.y + 1) / 2;
    let w = 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)), 0.7) * (1 - 0.65 * ss(0.78, 0.92, t)) + 0.012;
    // bultos de lo que hay dentro
    w *= 1 + fbm3(v.x * 1.5, v.y * 1.5, v.z * 1.5, 4) * 0.45;
    let y = v.y * 0.36 - 0.36;
    if (t > 0.92) { w = 0.02 + (t - 0.92) * 1.2; y = -0.06 + (t - 0.92) * 0.6; }
    p.setXYZ(i, v.x * w, y, v.z * w * 0.85);
  }
  g.translate(0, 0.02, 0);
  g.computeVertexNormals();
  setColors(g, (q) => 0.45 + 0.55 * ss(-0.72, -0.4, q.y));
  return ensureAttrs(g, (q) => 0.1);
}

function candleGeo() {
  const g = new THREE.CylinderGeometry(0.017, 0.019, 0.24, 18, 12);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    const drip = Math.max(0, fbm3(Math.cos(a) * 3, Math.sin(a) * 3, v.y * 6, 3)) * 0.006;
    p.setXYZ(i, v.x + Math.cos(a) * drip, v.y, v.z + Math.sin(a) * drip);
  }
  g.computeVertexNormals();
  return finish(g);
}

// ─────────────────────────────────────────────────────────────────────────────
const VARIANTS = {
  dama:        { H: 1.0, hover: 0.12, float: true,  headTilt: 0.42, lean: 0.06, hunch: 0.0, cloth: 'linen', hair: 'black', face: { mouthW: 0.012, mouthH: 0.024, mouthD: 0.034, mouthY: -0.064, longJaw: 1.6, gaunt: 0.018 } },
  meiga:       { H: 0.95, hover: 0.08, float: true, headTilt: 0.25, lean: 0.12, hunch: 0.18, cloth: 'linen', hair: 'grey', shawl: true, face: { mouthW: 0.017, mouthH: 0.02, mouthD: 0.03, wrinkle: 1, gaunt: 0.02, longJaw: 1.3 } },
  encapuchado: { H: 1.04, hover: 0.06, float: true, headTilt: 0.12, lean: 0.04, hunch: 0.1, cloth: 'wool', hood: true, candle: true, face: { mouthW: 0.02, mouthH: 0.012, mouthD: 0.022, socket: 0.03, gaunt: 0.024 } },
  viejo:       { H: 1.0, hover: 0.0, float: false, headTilt: 0.2, lean: 0.38, hunch: 0.42, cloth: 'coat', hair: 'grey', bald: true, sack: true, face: { mouthW: 0.022, mouthH: 0.012, mouthD: 0.028, wrinkle: 1.2, gaunt: 0.022, jaw: 0.8 } },
  trasno:      { H: 0.66, hover: 0.0, float: false, headTilt: 0.3, lean: 0.45, hunch: 0.5, cloth: 'coat', cap: true, bald: true, face: { mouthW: 0.034, mouthH: 0.008, mouthD: 0.026, wrinkle: 1.4, gaunt: 0.02, jaw: 0.7, a: 0.082, b: 0.098 } },
};
export const MODEL_VARIANTS = Object.keys(VARIANTS);

export function buildGhostModel(variant, U) {
  const V = VARIANTS[variant] || VARIANTS.dama;
  const T = {
    linen: linenTex(), wool: woolTex(), coat: coatTex(), skin: skinTex(), hair: hairTex(), grey: greyHairTex(), sack: sackTex(),
  };
  const skinMat = makeGhostMaterial(U, { ...T.skin, vertexColors: true, physical: true, sheen: 0.3, clearcoat: 0.25, roughness: 0.6, color: 0xc9d0d4, glowMul: 1, baseGlow: 0.03, normalScale: 0.6 });
  const clothTex = T[V.cloth];
  const clothMat = makeGhostMaterial(U, { ...clothTex, vertexColors: true, side: THREE.DoubleSide, physical: true, sheen: V.cloth === 'linen' ? 0.6 : 0.4, color: V.cloth === 'linen' ? 0xd8dcd8 : 0xffffff, glowMul: V.cloth === 'linen' ? 0.8 : 0.45, baseGlow: V.cloth === 'linen' ? 0.025 : 0.006, normalScale: 1.2 });
  const hairMat = makeGhostMaterial(U, { ...(V.hair === 'grey' ? T.grey : T.hair), vertexColors: true, side: THREE.DoubleSide, physical: true, clearcoat: V.hair === 'grey' ? 0 : 0.8, roughness: 0.35, glowMul: 0.35, baseGlow: 0.0 });
  const eyeMat = makeGhostMaterial(U, { physical: true, color: 0xdfe6e2, roughness: 0.12, clearcoat: 1, glowMul: 1.5, baseGlow: 0.18 });

  const root = new THREE.Group(); root.name = 'fantasma_' + variant;
  const body = new THREE.Group(); root.add(body);
  const S = V.H;
  const Y = { hips: 0.98 * S, chest: 1.2 * S, neck: 1.47 * S, head: 1.6 * S };
  const hips = new THREE.Group(); hips.position.y = Y.hips; body.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  const chest = new THREE.Group(); chest.position.y = Y.chest - Y.hips; spine.add(chest);
  const neck = new THREE.Group(); neck.position.y = Y.neck - Y.chest; chest.add(neck);
  const head = new THREE.Group(); head.position.y = Y.head - Y.neck; neck.add(head);
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; parent.add(m); return m; };

  // ── cabeza
  const headMesh = mesh(headGeo(V.face), skinMat, head, 0, 0.085 * S, 0.012 * S);
  headMesh.scale.setScalar(S < 0.8 ? 1.05 : 1);
  const hs = headMesh.scale.x;
  for (const sx of [-1, 1]) {
    const e = mesh(finish(new THREE.SphereGeometry(0.0105, 14, 10)), eyeMat, headMesh, sx * 0.029, 0.012, 0.064);
    e.scale.set(1, 0.85, 0.8);
  }
  const neckMesh = mesh(finish(limbGeo(0.2 * S, 0.031, 0.036, 3, 0.5, 16, 8)), skinMat, neck, 0, 0.17 * S, 0);
  neckMesh.rotation.x = -0.05;
  // pelo
  const hc = new THREE.Vector3(0, 0.085 * S, 0.012 * S);
  if (V.hair === 'black') {
    mesh(hairGeo({ count: 70, len: [0.55, 0.85], center: hc, width: 0.016, seed: 3, perClump: 4 }), hairMat, head);
    // flequillo largo que tapa la cara
    mesh(hairGeo({ count: 26, len: [0.4, 0.62], center: hc, width: 0.014, seed: 11, perClump: 3, region: (x, y, z) => z > 0.3 && y > 0.35 }), hairMat, head);
  } else if (V.hair === 'grey' && !V.bald) {
    mesh(hairGeo({ count: 40, len: [0.3, 0.5], center: hc, width: 0.012, seed: 5, perClump: 3, region: (x, y, z) => z < 0.4 }), hairMat, head);
  } else if (V.bald) {
    // mechones ralos colgando de la nuca
    mesh(hairGeo({ count: 22, len: [0.18, 0.4], A: 0.074 * hs, B: 0.102 * hs, C: 0.09 * hs, center: hc, width: 0.006, seed: 7, perClump: 3, region: (x, y, z) => z < -0.1 && y < 0.6 }), hairMat, head);
  }
  if (V.shawl) {
    // manto de lana que cubre cabeza y hombros (capucha reutilizada, más ancha)
    const woolMat = makeGhostMaterial(U, { ...T.wool, vertexColors: true, side: THREE.DoubleSide, physical: true, sheen: 0.4, glowMul: 0.4, baseGlow: 0.004, normalScale: 1.4 });
    const h = mesh(hoodGeo(), woolMat, head, 0, 0.07 * S, -0.005);
    h.scale.set(0.82, 0.86, 0.82);
    const mantle = mesh(clothLathe([[0.36, 0.78], [0.3, 0.95], [0.26, 1.12], [0.2, 1.3], [0.15, 1.42], [0.09, 1.5]].map(([r, y]) => [r * 0.95, y * S]), { seed: 5, folds: 1.3, frayH: 0.12, hemNoise: 0.1, sway: 0.8, front: -0.02 }), woolMat, spine, 0, -Y.hips, 0);
    mantle.name = 'manto';
  }
  if (V.hood) {
    const hood = mesh(hoodGeo(), clothMat, head, 0, 0.075 * S, -0.008);
    hood.scale.setScalar(1.03);
    // ojos: dos puntos de luz fría en el fondo de la capucha
    eyeMat.emissive = new THREE.Color(0.5, 0.65, 0.7);
  }
  if (V.cap) {
    const capMat = makeGhostMaterial(U, { ...T.wool, vertexColors: true, side: THREE.DoubleSide, physical: true, color: 0xff5544, sheen: 0.5, glowMul: 0.4 });
    const c = mesh(capGeo(), capMat, headMesh, 0, 0.055, -0.01);
    c.rotation.x = -0.25;
    for (const sx of [-1, 1]) {
      const ear = new THREE.ConeGeometry(0.018, 0.075, 10, 4); ear.translate(0, 0.0375, 0);
      const em = mesh(finish(ear), skinMat, headMesh, sx * 0.07, 0.0, -0.01);
      em.rotation.set(-0.3, 0, -sx * 1.15); em.scale.set(1, 1, 0.45);
    }
  }

  // ── tronco / ropa
  let torsoGeo;
  if (V.cloth === 'linen') {
    torsoGeo = clothLathe([[0.31, 0.2], [0.27, 0.42], [0.22, 0.7], [0.175, 0.92], [0.15, 1.02], [0.155, 1.15], [0.165, 1.26], [0.16, 1.36], [0.15, 1.44], [0.07, 1.5]].map(([r, y]) => [r, y * S]), { seed: 1, folds: 1.1, frayH: 0.1 * S, hemNoise: 0.08, sway: 1 });
  } else if (V.cloth === 'wool') {
    torsoGeo = clothLathe([[0.38, 0.0], [0.33, 0.25], [0.27, 0.6], [0.22, 0.95], [0.2, 1.12], [0.2, 1.3], [0.19, 1.42], [0.08, 1.52]].map(([r, y]) => [r, y * S]), { seed: 2, folds: 1.3, frayH: 0.1, hemNoise: 0.05, sway: 0.7 });
    // esclavina sobre los hombros
    mesh(clothLathe([[0.3, 1.1], [0.27, 1.25], [0.22, 1.38], [0.17, 1.46], [0.08, 1.54]].map(([r, y]) => [r, y * S]), { seed: 6, folds: 1.5, frayH: 0.07, hemNoise: 0.05, sway: 0.4 }), clothMat, spine, 0, -Y.hips, 0);
  } else {
    torsoGeo = clothLathe([[0.29, 0.42], [0.25, 0.6], [0.21, 0.85], [0.19, 1.0], [0.19, 1.15], [0.2, 1.28], [0.18, 1.4], [0.07, 1.48]].map(([r, y]) => [r, y * S]), { seed: 3, folds: 1.2, frayH: 0.12 * S, hemNoise: 0.09, sway: 0.8, front: 0.02 });
  }
  const torso = mesh(torsoGeo, clothMat, spine, 0, -Y.hips, 0);
  torso.name = 'ropa';

  // ── brazos
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.185 * S, (1.405 * S) - Y.chest, -0.005); chest.add(sh);
    const upLen = 0.34 * S, foLen = 0.33 * S * (variant === 'viejo' || variant === 'trasno' ? 1.25 : 1.1);
    const sleeveR = V.cloth === 'wool' ? [0.06, 0.13] : V.cloth === 'coat' ? [0.055, 0.065] : [0.055, 0.06];
    const sleeveLen = V.cloth === 'wool' ? upLen + foLen * 0.75 : V.cloth === 'coat' ? upLen + foLen * 0.62 : upLen * 0.95;
    mesh(finish(limbGeo(upLen, 0.036, 0.03, sx * 5, 0.3)), skinMat, sh);
    const sleeve = mesh(sleeveGeo(sleeveLen, sleeveR[0], sleeveR[1], sx * 3), clothMat, sh, 0, 0.02, 0);
    const el = new THREE.Group(); el.position.y = -upLen; sh.add(el);
    mesh(finish(limbGeo(foLen, 0.027, 0.019, sx * 9, 0.45)), skinMat, el);
    const wr = new THREE.Group(); wr.position.y = -foLen; el.add(wr);
    const hand = mesh(finish(handGeo(S < 0.8 ? 1.25 : 1.12, 0.28 + Math.random() * 0.12, sx * 2)), skinMat, wr);
    hand.scale.x = sx; // espejo
    arms.push({ sh, el, wr, sx, sleeve, hand });
  }

  // ── piernas / pies
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.085 * S, 0, 0); hips.add(hip);
    const thLen = 0.45 * S, shLen = 0.44 * S;
    const kn = new THREE.Group(); kn.position.y = -thLen; hip.add(kn);
    const an = new THREE.Group(); an.position.y = -shLen; kn.add(an);
    if (V.cloth === 'coat') {
      const trouserMat = clothMat;
      mesh(sleeveGeo(thLen + 0.02, 0.07, 0.06, sx * 2), trouserMat, hip, 0, 0.02, 0);
      mesh(sleeveGeo(shLen * 0.95, 0.06, 0.055, sx * 4), trouserMat, kn);
    }
    mesh(finish(limbGeo(shLen, 0.034, 0.022, sx * 11, 0.4)), skinMat, kn);
    const foot = mesh(finish(footGeo(S < 0.8 ? 1.2 : 1)), skinMat, an);
    legs.push({ hip, kn, an, foot, sx });
  }

  // ── accesorios
  let candle = null, sack = null;
  if (V.candle) {
    const right = arms[1];
    const wax = mesh(candleGeo(), makeGhostMaterial(U, { physical: true, color: 0xe9dfc6, roughness: 0.4, sheen: 0.3, glowMul: 0.3, baseGlow: 0.05 }), right.wr, 0.0, -0.06, 0.0);
    wax.rotation.z = 0;
    const flameMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uReveal: U.uReveal },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy+=position.xy; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `uniform float uTime; uniform float uReveal; varying vec2 vUv;
        void main(){ vec2 p=vUv*2.-1.; float w=sin(uTime*13.)*.05+sin(uTime*7.3)*.04; p.x+=w*(p.y+1.);
          float d=length(vec2(p.x*2.2,(p.y+.35)*1.)); float core=smoothstep(.75,.0,d)*smoothstep(1.,.2,p.y);
          float halo=exp(-length(p)*3.)*.35; vec3 c=mix(vec3(1.,.45,.12),vec3(1.,.9,.7),core);
          gl_FragColor=vec4(c*(core*1.6+halo)*clamp(uReveal,0.,1.),1.); }`,
    });
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.13), flameMat);
    flame.position.set(0, 0.135, 0); wax.add(flame); flame.frustumCulled = false;
    const light = new THREE.PointLight(0xff9a50, 0, 4.5, 1.6);
    light.position.set(0, 0.16, 0); wax.add(light);
    candle = { wax, flame, light };
  }
  if (V.sack) {
    const sm = makeGhostMaterial(U, { ...T.sack, vertexColors: true, physical: true, roughness: 0.95, glowMul: 0.25, baseGlow: 0.0, normalScale: 1.5 });
    sack = mesh(sackGeo(), sm, arms[0].wr, 0, -0.05, 0);
  }

  // ── animación procedural
  const st = { t: Math.random() * 100, tic: 1, ticT: { x: 0, y: 0, z: V.headTilt }, headCur: new THREE.Euler(0, 0, V.headTilt), phase: 0, look: 0 };
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const twitch = [0, 0];

  function update(dt, o = {}) {
    // o: { mode:'idle'|'walk'|'hunt', speed, lookAt:Vector3|null, intensity }
    st.t += dt;
    const t = st.t;
    const mode = o.mode || 'idle';
    const moving = mode !== 'idle' && (o.speed ?? 0) > 0.05;
    const hunt = mode === 'hunt';
    st.phase += dt * (moving ? (o.speed ?? 1) * (V.float ? 1.6 : 2.4) / S : 0.4);
    const ph = st.phase;

    // flotación / paso arrastrado
    if (V.float) {
      body.position.y = V.hover + Math.sin(t * 0.9) * 0.025 + (hunt ? Math.abs(Math.sin(ph * Math.PI)) * 0.03 : 0);
    } else {
      body.position.y = moving ? Math.abs(Math.sin(ph * Math.PI)) * 0.035 * S : 0;
    }
    body.rotation.z = Math.sin(t * 0.37) * 0.025 + (moving ? Math.sin(ph * Math.PI) * 0.05 : 0);
    body.rotation.x = 0;
    spine.rotation.x = V.lean + Math.sin(t * 0.5) * 0.02 + (hunt ? 0.18 : 0);
    spine.rotation.y = Math.sin(t * 0.23) * 0.05 + (moving ? Math.sin(ph * Math.PI) * 0.12 : 0);
    chest.rotation.x = V.hunch * 0.6 + Math.sin(t * 1.15) * 0.018;
    neck.rotation.x = -V.hunch * 0.55 + (hunt ? -0.15 : 0);

    // tics de cabeza: se queda quieta, y de golpe cambia de ángulo
    st.tic -= dt * (hunt ? 2.6 : 1);
    if (st.tic <= 0) {
      st.tic = 0.6 + Math.random() * (hunt ? 1.2 : 3.2);
      const big = Math.random() < 0.25;
      st.ticT.z = V.headTilt * (Math.random() < 0.8 ? 1 : -1) + (Math.random() - 0.5) * (big ? 1.1 : 0.35);
      st.ticT.x = (Math.random() - 0.5) * (big ? 0.7 : 0.25);
      st.ticT.y = (Math.random() - 0.5) * (big ? 1.4 : 0.4);
      twitch[0] = 0.12; twitch[1] = Math.random() * 6;
    }
    let ty = st.ticT.y, tx = st.ticT.x;
    if (o.lookAt) {
      head.updateWorldMatrix(true, false);
      tmpV.copy(o.lookAt); root.worldToLocal(tmpV);
      const yaw = Math.atan2(tmpV.x, tmpV.z);
      ty = THREE.MathUtils.clamp(yaw, -1.75, 1.75);          // gira el cuello más de lo humano
      tx = THREE.MathUtils.clamp(-Math.atan2(tmpV.y - Y.head, Math.hypot(tmpV.x, tmpV.z)) - V.lean * 0.5, -0.7, 0.7);
    }
    const k = 1 - Math.exp(-dt * 38);
    st.headCur.x += (tx - st.headCur.x) * k;
    st.headCur.y += (ty - st.headCur.y) * k;
    st.headCur.z += (st.ticT.z - st.headCur.z) * k;
    twitch[0] = Math.max(0, twitch[0] - dt);
    const tw = twitch[0] > 0 ? Math.sin(t * 90 + twitch[1]) * 0.05 * (twitch[0] / 0.12) : 0;
    head.rotation.set(st.headCur.x + Math.sin(t * 31) * 0.004, st.headCur.y * 0.65 + tw, st.headCur.z + tw * 0.5);
    neck.rotation.y = st.headCur.y * 0.35;

    // brazos colgando, inertes; en cacería se adelantan como para agarrar
    for (const a of arms) {
      const s = a.sx;
      const swing = moving ? Math.sin(ph * Math.PI + (s > 0 ? 0 : Math.PI)) * (hunt ? 0.12 : 0.22) : 0;
      let ax = -swing + Math.sin(t * 0.7 + s) * 0.03 - V.hunch * 0.3;
      let az = s * (0.07 + Math.sin(t * 0.5 + s * 2) * 0.015);
      let ex = -0.08 - V.hunch * 0.2;
      if (hunt) { ax -= s > 0 ? 0.9 : 0.6; ex -= 0.35; az = s * 0.12; }
      if (candle && s > 0 && !hunt) { ax = -0.35; ex = -1.45; az = 0.25; }
      a.sh.rotation.set(ax, 0, az);
      a.el.rotation.set(ex + Math.sin(t * 1.3 + s) * 0.02, 0, 0);
      a.wr.rotation.set(Math.sin(t * 2.1 + s * 3) * 0.05, s * 0.15, s * (0.05 + Math.max(0, Math.sin(t * 0.9 + s * 5)) * 0.08));
      if (candle && s > 0 && !hunt) a.wr.rotation.set(0.25 + V.lean * 0, 0, 0);
    }
    // piernas: flotando, puntas caídas; si camina, pasos arrastrados (una pierna cojea)
    for (const l of legs) {
      const s = l.sx;
      if (V.float) {
        l.hip.rotation.set(Math.sin(t * 0.6 + s) * 0.04 + (moving ? Math.sin(ph * Math.PI + (s > 0 ? 0 : Math.PI)) * 0.12 : 0), 0, s * 0.02);
        l.kn.rotation.set(0.05 + Math.max(0, Math.sin(t * 0.8 + s)) * 0.05, 0, 0);
        l.an.rotation.set(0.9 + Math.sin(t * 0.7 + s * 2) * 0.08, s * 0.1, 0);
      } else {
        const p = ph * Math.PI + (s > 0 ? 0 : Math.PI);
        const limp = s > 0 ? 0.45 : 1;
        const a = moving ? Math.sin(p) * 0.45 * limp : 0;
        l.hip.rotation.set(-V.lean * 0.6 - a, 0, s * 0.03);
        l.kn.rotation.set(0.25 + (moving ? Math.max(0, -Math.cos(p)) * 0.7 * limp : 0.15) + V.hunch * 0.3, 0, 0);
        l.an.rotation.set(-0.1 + (moving ? 0.25 * Math.max(0, Math.sin(p)) : 0) + (s > 0 ? 0.35 : 0), 0, 0);
      }
    }
    if (candle) {
      const f = 0.85 + Math.sin(t * 17) * 0.08 + Math.sin(t * 7.7) * 0.07 + (Math.random() - 0.5) * 0.06;
      candle.light.intensity = 1.6 * f * U.uReveal.value * (root.visible ? 1 : 0);
      candle.flame.scale.set(1, f, 1);
      candle.wax.rotation.set(-0.25 + 0.0, 0, -0.15);
    }
    if (sack) sack.rotation.set(Math.sin(t * 0.9) * 0.08, Math.sin(t * 0.4) * 0.2, Math.sin(t * 0.7) * 0.06 + 0.05 * Math.sin(t * 9) * Math.max(0, Math.sin(t * 0.3)));
  }

  // proxies para el proyector láser (capa 4: no se dibujan; EQUIPO puede hacer raycast)
  const proxyMat = new THREE.MeshBasicMaterial({ visible: true, colorWrite: false, depthWrite: false });
  const proxy = new THREE.Group();
  const pTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2 * S, 0.9 * S, 4, 8), proxyMat); pTorso.position.y = 0.95 * S; proxy.add(pTorso);
  const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.11 * S, 10, 8), proxyMat); pHead.position.y = 1.7 * S; proxy.add(pHead);
  const pLegs = new THREE.Mesh(new THREE.CapsuleGeometry(0.13 * S, 0.5 * S, 4, 8), proxyMat); pLegs.position.y = 0.35 * S; proxy.add(pLegs);
  proxy.traverse((o) => o.layers.set(4));
  root.add(proxy);

  return { root, variant, V, head, headMesh, arms, legs, candle, sack, update, proxy, height: 1.85 * S, mats: [skinMat, clothMat, hairMat, eyeMat] };
}

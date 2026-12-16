import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------
// Geometrías con UV en METROS: así cada material fija su escala real con texture.repeat.
// ---------------------------------------------------------------------------

export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  scaleBoxUV(g, w, h, d);
  return g;
}

// BoxGeometry: caras +x,-x,+y,-y,+z,-z con 4 vértices cada una (1 segmento)
function scaleBoxUV(g, w, h, d) {
  const uv = g.attributes.uv; const per = uv.count / 6;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < per; k++) {
    const i = f * per + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
  }
}

export function roundBoxGeo(w, h, d, r = 0.01, seg = 2) {
  const g = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  // UV planar aproximada en metros según la normal dominante
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) + d / 2, p.getY(i) + h / 2);
    else if (ay >= az) uv.setXY(i, p.getX(i) + w / 2, p.getZ(i) + d / 2);
    else uv.setXY(i, p.getX(i) + w / 2, p.getY(i) + h / 2);
  }
  return g;
}

export function planeGeo(w, h, u0 = 0, v0 = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * w, v0 + uv.getY(i) * h);
  return g;
}

export function cylGeo(rt, rb, h, seg = 16, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  const uv = g.attributes.uv; const circ = Math.PI * 2 * Math.max(rt, rb);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * h);
  return g;
}

export function latheGeo(points, seg = 24) {
  const pts = points.map((p) => new THREE.Vector2(p[0], p[1]));
  const g = new THREE.LatheGeometry(pts, seg);
  // longitud de perfil para V
  let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
  const maxR = Math.max(...points.map((p) => p[0]));
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * maxR, uv.getY(i) * len);
  return g;
}

export function sphereGeo(r, ws = 16, hs = 12) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r, uv.getY(i) * Math.PI * r);
  return g;
}

export function torusGeo(R, r, rs = 8, ts = 24, arc = Math.PI * 2) {
  const g = new THREE.TorusGeometry(R, r, rs, ts, arc);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * arc * R, uv.getY(i) * Math.PI * 2 * r);
  return g;
}

// Extrusión de un perfil 2D (Shape) con UV en metros
export function extrudeGeo(shape, depth, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 16 });
  return g; // ExtrudeGeometry ya usa coordenadas como UV (metros)
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

// ---------------------------------------------------------------------------
// Batcher: acumula geometrías estáticas ya transformadas y las fusiona por (zona, material, sombras)
// para mantener las llamadas de dibujo bajas.
// ---------------------------------------------------------------------------
export class Batcher {
  constructor() { this.buckets = new Map(); this.zone = 'ext'; this.parent = null; }
  setZone(z) { this.zone = z; }
  // Añade una geometría con una matriz de mundo (o relativa a this.parent si hay grupo de transformación)
  add(geo, material, matrix, { cast = true, receive = true } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    if (this.parent) g.applyMatrix4(this.parent);
    if (matrix) g.applyMatrix4(matrix);
    const key = `${this.zone}|${material.uuid}|${cast ? 1 : 0}${receive ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) { b = { material, geos: [], cast, receive, zone: this.zone }; this.buckets.set(key, b); }
    b.geos.push(g);
    return g;
  }
  box(material, w, h, d, x, y, z, ry = 0, opts) { return this.add(boxGeo(w, h, d), material, mat4(x, y, z, 0, ry, 0), opts); }
  rbox(material, w, h, d, x, y, z, ry = 0, r = 0.01, opts) { return this.add(roundBoxGeo(w, h, d, r), material, mat4(x, y, z, 0, ry, 0), opts); }
  // Ejecuta fn con una transformación de grupo (para muebles: coordenadas locales)
  group(x, y, z, ry, fn) {
    const prev = this.parent;
    const m = mat4(x, y, z, 0, ry, 0);
    this.parent = prev ? prev.clone().multiply(m) : m;
    try { fn(); } finally { this.parent = prev; }
  }
  build(root) {
    const meshes = [];
    for (const b of this.buckets.values()) {
      const g = mergeGeometries(b.geos, false);
      if (!g) continue;
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, b.material);
      m.castShadow = b.cast; m.receiveShadow = b.receive;
      m.matrixAutoUpdate = false; m.updateMatrix();
      m.userData.zone = b.zone; m.name = `batch_${b.zone}`;
      root.add(m); meshes.push(m);
      for (const gg of b.geos) gg.dispose();
    }
    this.buckets.clear();
    return meshes;
  }
}

// Convierte un punto local (respecto al grupo activo del batcher) a mundo
export function localToWorld(B, x, y, z) {
  const v = new THREE.Vector3(x, y, z); if (B.parent) v.applyMatrix4(B.parent); return v;
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { surface, grime } from './tex.js';

// Materiales PBR compartidos del equipo (se reutilizan entre herramientas)
const mats = new Map();

export function mat(name, opts = {}) {
  const key = name + JSON.stringify(opts);
  if (mats.has(key)) return mats.get(key);
  let m;
  const s = (k) => surface(k);
  switch (name) {
    case 'plasticDark': { const t = s('plastic'); m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0x1c1d1f, roughness: 0.62, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: 0.15, clearcoatRoughness: 0.5, map: grime(4, [255, 255, 255]) }); break; }
    case 'plasticColor': { const t = s('plastic'); m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0x8a1d12, roughness: 0.5, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.3, 0.3), clearcoat: 0.25, clearcoatRoughness: 0.35, map: grime(5) }); break; }
    case 'rubber': { const t = s('rubber'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x121212, roughness: 0.9, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.6, 0.6) }); break; }
    case 'knurl': { const t = s('knurl'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x2a2a2a, metalness: opts.metal ?? 0.6, roughness: 0.55, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.9, 0.9) }); break; }
    case 'chrome': { const t = s('brushed'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xd8d8d8, metalness: 1, roughness: 0.22, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.15, 0.15) }); break; }
    case 'alu': { const t = s('brushed'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x9a9ca0, metalness: 1, roughness: 0.38, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.25, 0.25) }); break; }
    case 'brass': { const t = s('metal'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xb08a46, metalness: 1, roughness: 0.38, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.2, 0.2) }); break; }
    case 'silver': { const t = s('metal'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xb9b6ae, metalness: 1, roughness: 0.3, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.25, 0.25) }); break; }
    case 'leather': { const t = s('leather'); m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0x4a2a17, roughness: 0.7, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.8, 0.8), sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x6b4a30), map: grime(12, [255, 240, 220]) }); break; }
    case 'wood': { const t = s('wood'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x5a3519, roughness: 0.6, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.5, 0.5), map: grime(21, [255, 235, 210]) }); break; }
    case 'ceramic': { const t = s('ceramic'); m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0xe8e1d0, roughness: 0.25, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.2, 0.2), clearcoat: 0.6, clearcoatRoughness: 0.2, map: grime(31) }); break; }
    case 'fabric': { const t = s('fabric'); m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x8b7a5c, roughness: 0.95, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.8, 0.8) }); break; }
    case 'glass': m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0x0b0d10, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.9, ior: 1.5 }); break;
    case 'paint': { const t = s('metal'); m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0x2b3a2a, metalness: 0.2, roughness: 0.45, roughnessMap: t.rough, normalMap: t.normal, normalScale: new THREE.Vector2(0.2, 0.2), clearcoat: 0.4, clearcoatRoughness: 0.3, map: grime(8) }); break; }
    case 'wax': m = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0xf1e8d2, roughness: 0.45, transmission: 0, thickness: 0.02, sheen: 0.5, sheenColor: new THREE.Color(0xffe8c0), emissive: 0x000000 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0x888888, roughness: 0.6 });
  }
  mats.set(key, m);
  return m;
}

// Material emisivo (LEDs). Clonable por instancia para poder animar.
export function ledMat(color) {
  return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.2, metalness: 0 });
}

const geos = new Map();
export function rbox(w, h, d, r = 0.004, seg = 3) {
  const key = [w, h, d, r, seg].join();
  if (!geos.has(key)) geos.set(key, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)));
  return geos.get(key);
}

export function cyl(rt, rb, h, seg = 32, open = false) {
  const key = ['c', rt, rb, h, seg, open].join();
  if (!geos.has(key)) geos.set(key, new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
  return geos.get(key);
}

// Cilindro biselado vía Lathe: perfil con chaflanes en ambos extremos
export function bevelCyl(r, h, bev = 0.002, seg = 40) {
  const key = ['bc', r, h, bev, seg].join();
  if (geos.has(key)) return geos.get(key);
  const p = [];
  p.push(new THREE.Vector2(0, -h / 2));
  p.push(new THREE.Vector2(r - bev, -h / 2));
  p.push(new THREE.Vector2(r - bev * 0.3, -h / 2 + bev * 0.3));
  p.push(new THREE.Vector2(r, -h / 2 + bev));
  p.push(new THREE.Vector2(r, h / 2 - bev));
  p.push(new THREE.Vector2(r - bev * 0.3, h / 2 - bev * 0.3));
  p.push(new THREE.Vector2(r - bev, h / 2));
  p.push(new THREE.Vector2(0, h / 2));
  const g = new THREE.LatheGeometry(p, seg);
  geos.set(key, g);
  return g;
}

export function lathe(points, seg = 48) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

// Forma de rectángulo redondeado (para Extrude)
export function roundRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function extrude(shape, depth, bevel = 0.002, segs = 3, curveSegments = 12) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments });
  g.translate(0, 0, -depth / 2);
  return g;
}

// Atajo: crea malla, posición, rotación, y la añade al padre
export function add(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  parent.add(m);
  return m;
}

// Tornillo de cabeza Phillips (pequeño)
export function screw(parent, pos, rot = [0, 0, 0], r = 0.0022) {
  const g = new THREE.Group();
  add(g, cyl(r, r, 0.0008, 16), mat('chrome', { color: 0x777777 }), [0, 0, 0], [Math.PI / 2, 0, 0]);
  const slot = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  add(g, rbox(r * 1.5, r * 0.35, 0.0006, 0.0001, 1), slot, [0, 0, 0.0004]);
  add(g, rbox(r * 0.35, r * 1.5, 0.0006, 0.0001, 1), slot, [0, 0, 0.0004]);
  g.position.set(...pos); g.rotation.set(...rot);
  parent.add(g);
  return g;
}

// Plano de serigrafía/pantalla con polygonOffset para evitar z-fighting
export function decal(parent, w, h, tex, pos, rot = [0, 0, 0], opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: opts.roughness ?? 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false, ...opts.extra });
  const mesh = add(parent, new THREE.PlaneGeometry(w, h), m, pos, rot);
  return mesh;
}

import * as THREE from 'three';
import { fbm3, noise3 } from './noise.js';

// Texturas procedurales del fantasma: color (sRGB) + normal (desde altura) + rugosidad.
const cache = new Map();

function build(key, size, fn, normalStrength = 2.5) {
  if (cache.has(key)) return cache.get(key);
  const col = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const h = new Float32Array(size * size);
  const o = { r: 0, g: 0, b: 0, h: 0, rough: 0.8 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = 1 - y / size;
      o.r = o.g = o.b = 0.5; o.h = 0; o.rough = 0.8;
      fn(u, v, o);
      const i = (y * size + x) * 4;
      col[i] = o.r * 255; col[i + 1] = o.g * 255; col[i + 2] = o.b * 255; col[i + 3] = 255;
      rough[i] = rough[i + 1] = rough[i + 2] = o.rough * 255; rough[i + 3] = 255;
      h[y * size + x] = o.h;
    }
  }
  const nrm = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const t = h[((y - 1 + size) % size) * size + x], b = h[((y + 1) % size) * size + x];
      let nx = (l - r) * normalStrength, ny = (b - t) * normalStrength, nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      nrm[i] = (nx * 0.5 + 0.5) * 255; nrm[i + 1] = (ny * 0.5 + 0.5) * 255; nrm[i + 2] = (nz * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
    }
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const res = { map: mk(col, true), normalMap: mk(nrm, false), roughnessMap: mk(rough, false) };
  cache.set(key, res);
  return res;
}

const TAU = Math.PI * 2;
// Ruido "tileable" en u (cilíndrico) para telas de revolución
const cyl = (u, v, f, oct = 4) => fbm3(Math.cos(u * TAU) * f / TAU, Math.sin(u * TAU) * f / TAU, v * f, oct);

export function linenTex() {
  // Camisón de lino viejo: trama fina, manchas de humedad, barro y moho hacia el bajo.
  return build('linen', 512, (u, v, o) => {
    const weave = Math.sin(u * TAU * 220) * 0.5 + Math.sin(v * TAU * 260) * 0.5;
    const n = cyl(u, v, 9), stain = cyl(u + 0.31, v, 3.5, 5);
    const damp = Math.max(0, stain - 0.05) * 2.2;
    const mud = Math.pow(Math.max(0, 1 - v * 2.6), 1.6) * (0.75 + 0.5 * cyl(u, v, 14));
    let c = 0.74 + n * 0.08 + weave * 0.025;
    c *= 1 - damp * 0.28;
    o.r = c * 0.93 - mud * 0.38; o.g = c * 0.92 - mud * 0.40; o.b = c * 0.88 - mud * 0.42;
    // moho verdoso en las manchas
    o.g += damp * 0.015; o.r -= damp * 0.03;
    o.h = weave * 0.15 + n * 0.6 + cyl(u, v, 40, 2) * 0.25;
    o.rough = 0.88 - damp * 0.35 - mud * 0.25;
  }, 3);
}

export function woolTex() {
  // Hábito de lana basta, casi negro, con costras de barro y cera derramada.
  return build('wool', 512, (u, v, o) => {
    const fib = cyl(u * 1.0, v * 6, 60, 3);
    const n = cyl(u, v, 7), patch = cyl(u + 0.7, v, 3, 4);
    const mud = Math.pow(Math.max(0, 1 - v * 3.0), 1.4);
    const wax = Math.max(0, cyl(u + 0.2, v, 18, 3) - 0.42) * 6;
    let c = 0.09 + n * 0.03 + fib * 0.02 + patch * 0.02;
    o.r = c * 1.1 + mud * 0.05 + wax * 0.35; o.g = c * 0.95 + mud * 0.04 + wax * 0.32; o.b = c * 0.85 + mud * 0.02 + wax * 0.26;
    o.h = fib * 0.7 + n * 0.5 + Math.sin(v * TAU * 90 + fib * 4) * 0.1 + wax * 0.3;
    o.rough = 0.95 - wax * 0.5;
  }, 3.5);
}

export function coatTex() {
  // Gabán raído de paño, parches y desgarros.
  return build('coat', 512, (u, v, o) => {
    const n = cyl(u, v, 8), fine = cyl(u, v, 70, 2), patch = cyl(u + 0.4, v, 2.5, 3);
    const mud = Math.pow(Math.max(0, 1 - v * 2.4), 1.5);
    let c = 0.13 + n * 0.04 + fine * 0.02;
    o.r = c * 1.05 + patch * 0.03 + mud * 0.06; o.g = c * 0.98 + mud * 0.045; o.b = c * 0.88 + mud * 0.02;
    o.h = n * 0.6 + fine * 0.4 + Math.abs(Math.sin(v * TAU * 40 + n * 6)) * 0.12;
    o.rough = 0.92;
  }, 3);
}

export function skinTex() {
  // Piel de ahogado: gris azulada, venas oscuras, livideces y poros.
  return build('skin', 512, (u, v, o) => {
    const n = fbm3(u * 6, v * 6, 0.5, 5);
    const pores = noise3(u * 160, v * 160, 2.0);
    const vein = Math.pow(1 - Math.abs(fbm3(u * 7, v * 9, 7.7, 5)), 14);
    const livor = Math.max(0, fbm3(u * 3, v * 3, 3.3, 3) + 0.1);
    let c = 0.66 + n * 0.06;
    o.r = c * 0.92 - vein * 0.25 + livor * 0.06; o.g = c * 0.95 - vein * 0.18 - livor * 0.04; o.b = c * 1.0 - vein * 0.05 + livor * 0.02;
    o.h = n * 0.4 + pores * 0.08 - vein * 0.25;
    o.rough = 0.55 + pores * 0.1 + n * 0.1;
  }, 2.5);
}

export function hairTex() {
  // Mechones: u a lo ancho de la cinta, v a lo largo. Mojado: brillo y oscuro.
  return build('hair', 256, (u, v, o) => {
    const s = noise3(u * 40, v * 0.8, 1.1) * 0.5 + noise3(u * 90, v * 2, 4.2) * 0.3;
    const c = 0.035 + Math.max(0, s) * 0.06;
    o.r = c; o.g = c * 0.95; o.b = c * 0.9;
    o.h = s;
    o.rough = 0.28 + (1 - Math.abs(s)) * 0.15;
  }, 2);
}

export function greyHairTex() {
  return build('greyhair', 256, (u, v, o) => {
    const s = noise3(u * 40, v * 0.8, 1.1) * 0.5 + noise3(u * 90, v * 2, 4.2) * 0.3;
    const c = 0.45 + s * 0.2;
    o.r = c; o.g = c * 0.97; o.b = c * 0.92;
    o.h = s;
    o.rough = 0.6;
  }, 2);
}

export function sackTex() {
  // Arpillera del saco
  return build('sack', 256, (u, v, o) => {
    const wx = Math.sin(u * TAU * 64), wy = Math.sin(v * TAU * 64);
    const n = fbm3(u * 5, v * 5, 9.1, 4);
    const c = 0.32 + n * 0.08 + (wx * wy) * 0.03;
    o.r = c * 1.0; o.g = c * 0.82; o.b = c * 0.58;
    o.h = Math.abs(wx) * 0.4 + Math.abs(wy) * 0.4 + n * 0.3;
    o.rough = 0.95;
  }, 4);
}

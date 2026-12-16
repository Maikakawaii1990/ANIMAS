import * as THREE from 'three';

// Texturas procedurales del equipo (canvas). Todo se cachea: se generan una vez.
const cache = new Map();

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// PRNG determinista
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// Ruido de valor 2D con octavas sobre una rejilla periódica (enlosable)
function valueNoise(w, h, cell, seed) {
  const r = rng(seed);
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const g = new Float32Array(gw * gh).map(() => r());
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const fx = x / cell, fy = y / cell;
      const x0 = Math.floor(fx) % gw, y0 = Math.floor(fy) % gh;
      const x1 = (x0 + 1) % gw, y1 = (y0 + 1) % gh;
      let tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = g[y0 * gw + x0], b = g[y0 * gw + x1], c = g[y1 * gw + x0], d = g[y1 * gw + x1];
      out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}

export function fbm(w, h, seed = 1, base = 64, oct = 4) {
  const out = new Float32Array(w * h);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const n = valueNoise(w, h, Math.max(2, base >> o), seed + o * 77);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

// Mapa de normales a partir de una altura (Sobel, enlosable)
export function heightToNormal(hgt, w, h, strength = 2) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const at = (x, y) => hgt[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      img.data[i] = (nx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function grayCanvas(vals, w, h, map = (v) => v) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, map(vals[i], i) * 255));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function toTex(c, { srgb = false, repeat = 1, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Arañazos finos sobre un canvas de rugosidad/altura
function scratches(g, w, h, r, n, color, maxLen = 0.3, width = 1) {
  g.strokeStyle = color; g.lineWidth = width;
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, a = r() * Math.PI * 2, l = (0.02 + r() * maxLen) * w;
    g.globalAlpha = 0.15 + r() * 0.5;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.3) * l * 0.5, y + Math.sin(a + 0.3) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.globalAlpha = 1;
}

// Juego PBR de "superficie": { normal, rough } según tipo
export function surface(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const S = 256;
  let hgt, roughC;
  const r = rng(kind.length * 131 + kind.charCodeAt(0));
  if (kind === 'plastic') {
    // plástico granulado (texturizado de carcasa) + huellas y rozaduras
    const n = fbm(S, S, 11, 4, 2);
    hgt = n;
    roughC = grayCanvas(fbm(S, S, 5, 64, 4), S, S, (v) => 0.5 + (v - 0.5) * 0.5);
    const g = roughC.getContext('2d');
    for (let i = 0; i < 6; i++) { // huellas dactilares: manchas brillantes
      const x = r() * S, y = r() * S, rad = 10 + r() * 22;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(60,60,60,0.55)'); gr.addColorStop(1, 'rgba(60,60,60,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    scratches(g, S, S, r, 60, '#ddd', 0.12);
  } else if (kind === 'rubber') {
    const n = fbm(S, S, 21, 8, 3);
    hgt = n;
    roughC = grayCanvas(n, S, S, (v) => 0.82 + v * 0.15);
    scratches(roughC.getContext('2d'), S, S, r, 25, '#888', 0.1);
  } else if (kind === 'knurl') {
    hgt = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = Math.abs(Math.sin((x + y) * Math.PI / 8)), b = Math.abs(Math.sin((x - y) * Math.PI / 8));
      hgt[y * S + x] = Math.min(a, b);
    }
    roughC = grayCanvas(fbm(S, S, 3, 32, 3), S, S, (v) => 0.55 + v * 0.3);
  } else if (kind === 'brushed') {
    hgt = new Float32Array(S * S);
    const line = new Float32Array(S).map(() => r());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) hgt[y * S + x] = line[y] * 0.4 + 0.3 * Math.sin(x * 0.02 + line[y] * 6);
    roughC = grayCanvas(hgt, S, S, (v) => 0.22 + v * 0.18);
    scratches(roughC.getContext('2d'), S, S, r, 90, '#999', 0.2);
  } else if (kind === 'leather') {
    // grano celular (Worley aproximado)
    const pts = []; for (let i = 0; i < 380; i++) pts.push([r() * S, r() * S]);
    hgt = new Float32Array(S * S);
    const grid = new Map();
    const cs = 16;
    for (const p of pts) { const k = `${(p[0] / cs) | 0},${(p[1] / cs) | 0}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
    const nc = S / cs;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9;
      const cx = (x / cs) | 0, cy = (y / cs) | 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const gx = (cx + ox + nc) % nc, gy = (cy + oy + nc) % nc;
        const list = grid.get(`${gx},${gy}`); if (!list) continue;
        for (const p of list) {
          let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y);
          dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
      }
      hgt[y * S + x] = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 6);
    }
    const n = fbm(S, S, 9, 64, 3);
    roughC = grayCanvas(hgt, S, S, (v, i) => 0.55 + v * 0.2 + (n[i] - 0.5) * 0.3);
    scratches(roughC.getContext('2d'), S, S, r, 30, '#bbb', 0.15, 1.5);
  } else if (kind === 'paper') {
    hgt = fbm(S, S, 41, 16, 4);
    roughC = grayCanvas(hgt, S, S, (v) => 0.85 + v * 0.12);
  } else if (kind === 'wood') {
    hgt = new Float32Array(S * S);
    const n = fbm(S, S, 17, 32, 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = Math.sin((x * 0.15 + n[y * S + x] * 9)) * 0.5 + 0.5;
      hgt[y * S + x] = v * 0.6 + n[y * S + x] * 0.4;
    }
    roughC = grayCanvas(hgt, S, S, (v) => 0.5 + v * 0.3);
  } else if (kind === 'ceramic') {
    hgt = fbm(S, S, 71, 32, 3);
    roughC = grayCanvas(hgt, S, S, (v) => 0.18 + v * 0.2);
    scratches(roughC.getContext('2d'), S, S, r, 40, '#aaa', 0.1);
  } else if (kind === 'fabric') {
    hgt = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) hgt[y * S + x] = (Math.sin(x * 1.6) * Math.sin(y * 1.6)) * 0.5 + 0.5;
    roughC = grayCanvas(fbm(S, S, 5, 16, 2), S, S, (v) => 0.85 + v * 0.15);
  } else { // metal pintado / genérico
    hgt = fbm(S, S, 33, 16, 4);
    roughC = grayCanvas(fbm(S, S, 7, 64, 4), S, S, (v) => 0.35 + v * 0.35);
    scratches(roughC.getContext('2d'), S, S, r, 80, '#eee', 0.15);
  }
  const strength = { plastic: 1.2, rubber: 3, knurl: 3, brushed: 0.6, leather: 2.5, paper: 1.5, wood: 2, ceramic: 1, fabric: 2 }[kind] ?? 1.5;
  const out = { normal: toTex(heightToNormal(hgt, S, S, strength)), rough: toTex(roughC) };
  cache.set(kind, out);
  return out;
}

// Mapa de suciedad/desgaste en los bordes no es trivial sin bakes; usamos una textura de "grime" para color
export function grime(seed = 3, tint = [255, 255, 255]) {
  const key = 'grime' + seed + tint.join();
  if (cache.has(key)) return cache.get(key);
  const S = 256;
  const n = fbm(S, S, seed, 64, 5);
  const c = canvas(S);
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const v = 0.78 + n[i] * 0.3;
    img.data[i * 4] = Math.min(255, tint[0] * v);
    img.data[i * 4 + 1] = Math.min(255, tint[1] * v);
    img.data[i * 4 + 2] = Math.min(255, tint[2] * v);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = toTex(c, { srgb: true });
  cache.set(key, t);
  return t;
}

// Rejilla perforada (altavoz): alphaMap + normal
export function grilleTex(holes = 14) {
  const key = 'grille' + holes;
  if (cache.has(key)) return cache.get(key);
  const S = 256;
  const c = canvas(S); const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  const step = S / holes;
  g.fillStyle = '#000';
  for (let y = 0; y < holes; y++) for (let x = 0; x < holes; x++) {
    const ox = (y % 2) * step * 0.5;
    g.beginPath(); g.arc(x * step + step / 2 + ox, y * step + step / 2, step * 0.3, 0, Math.PI * 2); g.fill();
  }
  const t = toTex(c);
  cache.set(key, t);
  return t;
}

// Cookie (proyección) del reflector de la linterna: anillos, punto caliente, imperfecciones.
export function flashlightCookie() {
  if (cache.has('cookie')) return cache.get('cookie');
  const S = 512, c = canvas(S), g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const n = fbm(S, S, 91, 64, 4);
  const n2 = fbm(S, S, 13, 16, 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x - S / 2) / (S / 2), dy = (y - S / 2) / (S / 2);
    const r = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    // perfil radial: punto caliente + corona + anillos del reflector facetado
    let v = Math.exp(-r * r * 9) * 1.0;                       // punto caliente
    v += 0.42 * Math.exp(-Math.pow((r - 0.34) / 0.12, 2));     // corona
    v += 0.16 * Math.exp(-Math.pow((r - 0.55) / 0.035, 2));    // anillo fino
    v += 0.08 * Math.exp(-Math.pow((r - 0.70) / 0.03, 2));
    v += 0.22 * Math.max(0, 1 - r) ;                           // relleno (spill)
    v -= 0.10 * Math.exp(-Math.pow((r - 0.17) / 0.03, 2));     // anillo oscuro (sombra del LED)
    v *= 0.88 + 0.12 * Math.sin(a * 12 + r * 6);               // facetas del reflector
    v *= 0.85 + n[y * S + x] * 0.3;                            // suciedad en la lente
    v *= 0.92 + n2[y * S + x] * 0.16;
    v *= Math.max(0, 1 - Math.pow(r, 6));
    const i = (y * S + x) * 4;
    const k = Math.max(0, Math.min(1, v));
    img.data[i] = 255 * k; img.data[i + 1] = 248 * k; img.data[i + 2] = 230 * k; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // una mancha / arañazo en la lente
  g.globalCompositeOperation = 'multiply';
  g.strokeStyle = 'rgba(120,120,120,0.5)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(S * 0.3, S * 0.62); g.quadraticCurveTo(S * 0.45, S * 0.55, S * 0.62, S * 0.66); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  cache.set('cookie', t);
  return t;
}

// Cookie de rejilla de puntos para el proyector láser
export function dotsCookie() {
  if (cache.has('dots')) return cache.get('dots');
  const S = 1024, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const N = 40, step = S / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = x * step + step / 2, cy = y * step + step / 2;
    const r = Math.hypot(cx - S / 2, cy - S / 2) / (S / 2);
    if (r > 0.98) continue;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, step * 0.16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(cx - step / 2, cy - step / 2, step, step);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('dots', t);
  return t;
}

export function uvCookie() {
  if (cache.has('uvc')) return cache.get('uvc');
  const S = 256, c = canvas(S), g = c.getContext('2d');
  const n = fbm(S, S, 5, 32, 3);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const r = Math.hypot(x - S / 2, y - S / 2) / (S / 2);
    let v = Math.exp(-r * r * 4) * 0.9 + 0.25 * Math.max(0, 1 - r);
    // 6 LEDs: ligeros lóbulos
    const a = Math.atan2(y - S / 2, x - S / 2);
    v *= 0.85 + 0.15 * Math.cos(a * 6);
    v *= 0.9 + n[y * S + x] * 0.2;
    v *= Math.max(0, 1 - Math.pow(r, 5));
    const i = (y * S + x) * 4; const k = Math.min(1, v) * 255;
    img.data[i] = k; img.data[i + 1] = k; img.data[i + 2] = k; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('uvc', t);
  return t;
}

// Textura de sprite suave (humo, brillos)
export function softSprite() {
  if (cache.has('soft')) return cache.get('soft');
  const S = 128, c = canvas(S), g = c.getContext('2d');
  const n = fbm(S, S, 8, 16, 3);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const r = Math.hypot(x - S / 2, y - S / 2) / (S / 2);
    const a = Math.max(0, 1 - r); const v = a * a * (0.6 + n[y * S + x] * 0.8);
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, v * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  cache.set('soft', t);
  return t;
}

// Etiqueta impresa: canvas con texto (para serigrafías en carcasas)
export function labelTex(w, h, draw, srgb = true) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

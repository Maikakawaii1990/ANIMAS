// Ruido procedural tileable (periódico) para generar texturas sin assets externos.
// Todo trabaja sobre campos Float32Array de tamaño W×H con envoltura en los bordes.

export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// Capa de ruido de valor periódica: `cx`×`cy` celdas que cubren el campo entero.
function valueLayer(out, W, H, cx, cy, amp, rand) {
  const grid = new Float32Array(cx * cy);
  for (let i = 0; i < grid.length; i++) grid[i] = rand() * 2 - 1;
  const sx = cx / W, sy = cy / H;
  // Precalcular índices/pesos por columna
  const x0a = new Int32Array(W), x1a = new Int32Array(W), fxa = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const gx = x * sx; const xi = Math.floor(gx);
    x0a[x] = xi % cx; x1a[x] = (xi + 1) % cx; fxa[x] = smooth(gx - xi);
  }
  for (let y = 0; y < H; y++) {
    const gy = y * sy; const yi = Math.floor(gy); const fy = smooth(gy - yi);
    const r0 = (yi % cy) * cx, r1 = ((yi + 1) % cy) * cx;
    let o = y * W;
    for (let x = 0; x < W; x++, o++) {
      const fx = fxa[x];
      const a = grid[r0 + x0a[x]], b = grid[r0 + x1a[x]];
      const c = grid[r1 + x0a[x]], d = grid[r1 + x1a[x]];
      const top = a + (b - a) * fx, bot = c + (d - c) * fx;
      out[o] += (top + (bot - top) * fy) * amp;
    }
  }
}

// fBm tileable normalizado a 0..1. `scale` = nº de celdas de la primera octava en X (Y proporcional).
export function fbm(W, H, { scale = 4, octaves = 5, persistence = 0.5, lacunarity = 2, seed = 1, aspect = null } = {}) {
  const out = new Float32Array(W * H);
  const rand = rng(seed);
  let amp = 1, cx = scale, cy = Math.max(1, Math.round(scale * (aspect ?? H / W)));
  for (let o = 0; o < octaves; o++) {
    valueLayer(out, W, H, Math.max(1, Math.round(cx)), Math.max(1, Math.round(cy)), amp, rand);
    amp *= persistence; cx *= lacunarity; cy *= lacunarity;
  }
  return normalize(out);
}

export function normalize(f) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < f.length; i++) { const v = f[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
  const k = mx > mn ? 1 / (mx - mn) : 0;
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) * k;
  return f;
}

// Ruido celular (Worley) tileable: devuelve {f1, f2, id} por píxel.
export function worley(W, H, { cells = 8, seed = 1, jitter = 1, cellsY = null } = {}) {
  const cy = cellsY ?? Math.max(1, Math.round(cells * H / W)), cx = cells;
  const rand = rng(seed);
  const px = new Float32Array(cx * cy), py = new Float32Array(cx * cy), pid = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const k = j * cx + i;
    px[k] = (i + 0.5 + (rand() - 0.5) * jitter) / cx;
    py[k] = (j + 0.5 + (rand() - 0.5) * jitter) / cy;
    pid[k] = rand();
  }
  const f1 = new Float32Array(W * H), f2 = new Float32Array(W * H), id = new Float32Array(W * H);
  const aspect = H / W;
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H; const cj = Math.floor(v * cy);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W; const ci = Math.floor(u * cx);
      let d1 = 1e9, d2 = 1e9, best = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = (ci + di + cx) % cx, jj = (cj + dj + cy) % cy, k = jj * cx + ii;
        let dx = px[k] + Math.floor((ci + di) / cx) * 1 - u;
        let dy = py[k] + Math.floor((cj + dj) / cy) * 1 - v;
        // ajustar envoltura
        if (ci + di < 0) dx = px[k] - 1 - u; else if (ci + di >= cx) dx = px[k] + 1 - u; else dx = px[k] - u;
        if (cj + dj < 0) dy = py[k] - 1 - v; else if (cj + dj >= cy) dy = py[k] + 1 - v; else dy = py[k] - v;
        dy *= aspect;
        const d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; best = pid[k]; } else if (d < d2) d2 = d;
      }
      const o = y * W + x;
      f1[o] = Math.sqrt(d1) * cx; f2[o] = Math.sqrt(d2) * cx; id[o] = best;
    }
  }
  return { f1, f2, id };
}

// Muestreo bilineal con envoltura de un campo
export function sample(f, W, H, u, v) {
  u = ((u % 1) + 1) % 1 * W; v = ((v % 1) + 1) % 1 * H;
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
  const x1 = (x0 + 1) % W, y1 = (y0 + 1) % H;
  const a = f[y0 * W + x0], b = f[y0 * W + x1], c = f[y1 * W + x0], d = f[y1 * W + x1];
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}

// Desenfoque de caja separable con envoltura (r píxeles)
export function blur(f, W, H, r) {
  if (r < 1) return f;
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let acc = 0; const row = y * W;
    for (let k = -r; k <= r; k++) acc += f[row + ((k + W) % W)];
    for (let x = 0; x < W; x++) {
      tmp[row + x] = acc / n;
      acc += f[row + ((x + r + 1) % W)] - f[row + ((x - r + W) % W)];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[((k + H) % H) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = acc / n;
      acc += tmp[((y + r + 1) % H) * W + x] - tmp[((y - r + H) % H) * W + x];
    }
  }
  return out;
}

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

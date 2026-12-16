// Utilidades DSP: buffers de ruido, respuestas al impulso sintéticas y generadores offline.
// Todo se calcula en JS una sola vez (o bajo demanda para sonidos con variación).

export function rng(a = 0, b = 1) { return a + Math.random() * (b - a); }
export function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

export function noiseBuffer(ac, seconds, kind = 'white', channels = 1) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(channels, len, ac.sampleRate);
  for (let c = 0; c < channels; c++) {
    const d = buf.getChannelData(c);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { // brown
        last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5;
      }
    }
    // Fundido de bucle: mezcla los últimos 20 ms con los primeros para evitar el clic.
    const f = Math.floor(ac.sampleRate * 0.02);
    for (let i = 0; i < f; i++) { const k = i / f; d[len - f + i] = d[len - f + i] * (1 - k) + d[i] * k; }
  }
  return buf;
}

// Respuesta al impulso sintética: reflexiones tempranas + cola difusa con amortiguación de agudos creciente.
export function impulseResponse(ac, { dur = 2, rt60 = 1.5, damp = 0.85, early = [], predelay = 0.008, gain = 1 }) {
  const sr = ac.sampleRate, len = Math.floor(sr * dur);
  const buf = ac.createBuffer(2, len, sr);
  const k = 6.9 / rt60;
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    const pre = Math.floor(predelay * sr);
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      const a = Math.min(0.97, 0.05 + (t / dur) * damp);
      lp += ((Math.random() * 2 - 1) - lp) * (1 - a);
      const fadeIn = Math.min(1, t / 0.012);
      d[i] = lp * Math.exp(-k * t) * fadeIn * gain * (1 + a * 1.6);
    }
    for (const [time, amp] of early) {
      const idx = Math.floor((time + rng(-0.003, 0.003)) * sr);
      if (idx < len) { d[idx] += amp * (c ? rng(0.6, 1) : rng(0.6, 1)) * (Math.random() < 0.5 ? -1 : 1); if (idx + 1 < len) d[idx + 1] += amp * 0.5; }
    }
    // final suave
    const f = Math.floor(sr * 0.05);
    for (let i = 0; i < f; i++) d[len - 1 - i] *= i / f;
  }
  return buf;
}

// Lluvia: siseo rosa + miles de gotas con decaimiento exponencial. Estéreo descorrelado, en bucle.
export function rainBuffer(ac, seconds = 5, { dropsPerSec = 900, tauMin = 0.0006, tauMax = 0.004, hiss = 0.35, heavyDrops = 0.04 } = {}) {
  const sr = ac.sampleRate, len = Math.floor(sr * seconds);
  const buf = ac.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * hiss;
    }
    const n = Math.floor(dropsPerSec * seconds);
    for (let j = 0; j < n; j++) {
      const start = (Math.random() * len) | 0;
      const heavy = Math.random() < heavyDrops;
      const amp = Math.pow(Math.random(), 3) * (heavy ? 1.4 : 0.6);
      const tau = rng(tauMin, tauMax) * (heavy ? 3 : 1);
      const span = Math.floor(tau * sr * 5);
      const ring = heavy ? rng(1800, 4200) : 0;
      for (let s = 0; s < span; s++) {
        const t = s / sr;
        let v = (Math.random() * 2 - 1) * Math.exp(-t / tau);
        if (ring) v = v * 0.5 + Math.sin(6.283 * ring * t * (1 - t * 18)) * Math.exp(-t / (tau * 0.7)) * 0.8;
        d[(start + s) % len] += v * amp;
      }
    }
  }
  return buf;
}

// Crujido de madera por adherencia-deslizamiento (stick-slip): tren de impulsos con frecuencia irregular.
export function creakBuffer(ac, seconds, { base = 180, wobble = 0.45, rough = 0.25 } = {}) {
  const sr = ac.sampleRate, len = Math.floor(sr * seconds);
  const buf = ac.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  let phase = 0, walk = 0;
  const p1 = rng(0, 6.28), f1 = rng(0.4, 1.3), p2 = rng(0, 6.28), f2 = rng(2, 4);
  let ringPhase = 0, ringAmp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr, u = t / seconds;
    walk += (Math.random() * 2 - 1) * 0.002; walk *= 0.9995;
    const env = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.6 * (0.7 + 0.3 * Math.sin(t * 9 + p2));
    const f = base * (1 + wobble * Math.sin(6.283 * f1 * t + p1) + 0.12 * Math.sin(6.283 * f2 * t) + walk * 8);
    phase += Math.max(20, f) / sr;
    if (phase >= 1) {
      phase -= 1;
      ringAmp = env * (1 - rough + rough * Math.random() * 2);
      ringPhase = 0;
    }
    ringPhase += 1 / sr;
    const imp = ringAmp * Math.exp(-ringPhase * 900) * (Math.sin(ringPhase * 6.283 * 1400) + 0.6 * Math.sin(ringPhase * 6.283 * 3100));
    d[i] = imp + (Math.random() * 2 - 1) * 0.015 * env;
  }
  return buf;
}

// Trueno: chasquido inicial + retumbo con "rodaduras" (sumas de senos lentos) sobre ruido marrón.
export function thunderBuffer(ac, seconds = 8, near = 0.5) {
  const sr = ac.sampleRate, len = Math.floor(sr * seconds);
  const buf = ac.createBuffer(2, len, sr);
  const rolls = Array.from({ length: 7 }, () => [rng(0.2, 2.2), rng(0, 6.28), rng(0.3, 1)]);
  const bursts = Array.from({ length: 5 + ((Math.random() * 5) | 0) }, () => [rng(0.05, seconds * 0.6), rng(0.3, 1), rng(0.15, 0.6)]);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let last = 0, lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      let roll = 0;
      for (const [f, p, a] of rolls) roll += a * (0.5 + 0.5 * Math.sin(6.283 * f * t + p + c * 0.4));
      roll /= rolls.length;
      let b = 0;
      for (const [bt, ba, bd] of bursts) if (t > bt) b += ba * Math.exp(-(t - bt) / bd);
      const env = Math.min(1, t / 0.08) * Math.exp(-t / (seconds * 0.32));
      let v = last * 3.2 * env * (0.35 + roll * 0.9 + b * 0.7);
      // chasquido cercano
      if (t < 0.25) { lp += (w - lp) * 0.35; v += lp * near * 1.6 * Math.exp(-t / 0.05); }
      d[i] = v;
    }
  }
  return buf;
}

// Crepitar (estática de radio / chispas): clics esporádicos.
export function crackleBuffer(ac, seconds = 2, density = 60) {
  const sr = ac.sampleRate, len = Math.floor(sr * seconds);
  const buf = ac.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const n = Math.floor(density * seconds);
  for (let j = 0; j < n; j++) {
    const s0 = (Math.random() * len) | 0, a = Math.pow(Math.random(), 2) * (Math.random() < 0.5 ? -1 : 1);
    const span = (rng(0.0003, 0.003) * sr) | 0;
    for (let s = 0; s < span; s++) d[(s0 + s) % len] += a * (1 - s / span) * (Math.random() * 0.6 + 0.4);
  }
  return buf;
}

// Curvas de distorsión
export function softClip(amount = 3, n = 1024) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * amount) / Math.tanh(amount); }
  return c;
}
export function crushCurve(steps = 12, n = 2048) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.round(x * steps) / steps; }
  return c;
}

// Formantes españoles aproximados (F1, F2, F3)
export const VOWELS = {
  a: [730, 1250, 2550], e: [460, 1850, 2550], i: [300, 2250, 3000], o: [480, 900, 2450], u: [320, 760, 2350],
};

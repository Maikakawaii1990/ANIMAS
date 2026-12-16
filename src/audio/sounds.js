// Biblioteca de sonidos sintetizados. Cada sonido: (A, out, t, o) => { dur, rev }
//   A: motor (ac, buffers, utilidades), out: nodo de salida del sonido, t: tiempo de inicio, o: opciones
import { rng, pick, creakBuffer, thunderBuffer, softClip, crushCurve, VOWELS } from './dsp.js';

// ---- utilidades de grafo ----
function noise(A, kind = 'white', t, dur, rate = 1) {
  const s = A.ac.createBufferSource();
  s.buffer = A.buf[kind]; s.loop = true; s.playbackRate.value = rate;
  s.start(t, rng(0, s.buffer.duration - 0.1)); s.stop(t + dur + 0.05);
  return s;
}
function filt(A, type, freq, Q = 0.707, gain = 0) {
  const f = A.ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q; if (gain) f.gain.value = gain;
  return f;
}
function gain(A, v = 0) { const g = A.ac.createGain(); g.gain.value = v; return g; }
function osc(A, type, freq, t, dur) {
  const o = A.ac.createOscillator(); o.type = type; o.frequency.value = freq; o.start(t); o.stop(t + dur + 0.05); return o;
}
// Envolvente percusiva: ataque lineal + caída exponencial
function perc(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(0.0001, t + a, d / 4);
}
function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }

// ---- PASOS ----
function pasos(A, out, t, o) {
  const r = o.rate ?? 1;
  const surface = o.surface || (A.insideAt(o.pos) ? 'madera' : 'piedra');
  if (surface === 'madera') {
    // talón + punta, cuerpo resonante de tarima
    for (const [dt, amp] of [[0, 1], [rng(0.03, 0.05), rng(0.35, 0.55)]]) {
      const n = noise(A, 'white', t + dt, 0.15);
      const bp = filt(A, 'bandpass', rng(170, 260) * r, 1.4);
      const lp = filt(A, 'lowpass', 2200 * r);
      const g = gain(A); perc(g, t + dt, 0.002, 0.9 * amp, rng(0.06, 0.1));
      chain(n, bp, lp, g, out);
      const th = osc(A, 'sine', 95 * r, t + dt, 0.12);
      th.frequency.setValueAtTime(110 * r, t + dt); th.frequency.exponentialRampToValueAtTime(48, t + dt + 0.08);
      const gt = gain(A); perc(gt, t + dt, 0.003, 0.7 * amp, 0.08); chain(th, gt, out);
      const cl = noise(A, 'white', t + dt, 0.03);
      const hp = filt(A, 'highpass', 2500); const gc = gain(A); perc(gc, t + dt, 0.001, 0.12 * amp, 0.012);
      chain(cl, hp, gc, out);
    }
    if (Math.random() < 0.18) { // tabla que cruje bajo el peso
      const s = A.ac.createBufferSource(); s.buffer = creakBuffer(A.ac, 0.35, { base: rng(260, 420), wobble: 0.3 });
      const bp = filt(A, 'bandpass', rng(700, 1300), 2.5); const g = gain(A, rng(0.25, 0.5));
      chain(s, bp, g, out); s.start(t + 0.05);
    }
    return { dur: 0.5, rev: 0.25 };
  }
  // granito mojado / grava
  const n = noise(A, 'white', t, 0.2);
  const hp = filt(A, 'bandpass', 2400 * r, 0.8); const g = gain(A); perc(g, t, 0.002, 0.5, 0.05);
  chain(n, hp, g, out);
  for (let i = 0; i < 7; i++) { // granos de grava
    const tt = t + rng(0, 0.09);
    const gn = noise(A, 'white', tt, 0.03); const bp = filt(A, 'bandpass', rng(2500, 6000), 3);
    const gg = gain(A); perc(gg, tt, 0.001, rng(0.1, 0.35), 0.012); chain(gn, bp, gg, out);
  }
  const splash = noise(A, 'pink', t + 0.01, 0.3); const bs = filt(A, 'bandpass', rng(900, 1500), 1.2);
  const gs = gain(A); perc(gs, t + 0.01, 0.01, 0.35, 0.14); chain(splash, bs, gs, out);
  const th = osc(A, 'sine', 80, t, 0.1); const gt = gain(A); perc(gt, t, 0.002, 0.4, 0.05); chain(th, gt, out);
  return { dur: 0.45, rev: 0.12 };
}

// ---- PUERTA QUE CRUJE ----
function puerta_cruje(A, out, t, o) {
  const dur = rng(1.0, 2.1) / (o.rate ?? 1);
  const s = A.ac.createBufferSource();
  s.buffer = creakBuffer(A.ac, dur, { base: rng(120, 230) * (o.rate ?? 1), wobble: rng(0.3, 0.6), rough: rng(0.15, 0.35) });
  const body1 = filt(A, 'bandpass', rng(380, 520), 2.2);
  const body2 = filt(A, 'bandpass', rng(1100, 1600), 4);
  const body3 = filt(A, 'peaking', 2800, 3, 6);
  const g1 = gain(A, 0.9), g2 = gain(A, 0.7), sum = gain(A, 1.2);
  s.connect(body1); s.connect(body2); body1.connect(g1); body2.connect(g2); g1.connect(sum); g2.connect(sum);
  chain(sum, body3, out);
  const bisagra = filt(A, 'highpass', 3000); const gh = gain(A, 0.25); chain(s, bisagra, gh, out);
  s.start(t);
  return { dur: dur + 0.2, rev: 0.4 };
}

// ---- PORTAZO ----
function portazo(A, out, t, o) {
  const thump = osc(A, 'sine', 70, t, 0.6);
  thump.frequency.setValueAtTime(90, t); thump.frequency.exponentialRampToValueAtTime(38, t + 0.35);
  const gt = gain(A); perc(gt, t, 0.003, 1.2, 0.45); chain(thump, gt, out);
  const body = noise(A, 'brown', t, 0.6); const lp = filt(A, 'lowpass', 500); const gb = gain(A); perc(gb, t, 0.002, 1.4, 0.3);
  chain(body, lp, gb, out);
  const crack = noise(A, 'white', t, 0.08); const hp = filt(A, 'bandpass', 2200, 0.8); const gc = gain(A); perc(gc, t, 0.001, 0.9, 0.035);
  chain(crack, hp, gc, out);
  // vibración del marco / pestillo
  for (let i = 0; i < 6; i++) {
    const tt = t + 0.04 + i * rng(0.025, 0.06);
    const n = noise(A, 'white', tt, 0.03); const bp = filt(A, 'bandpass', rng(1500, 3200), 6);
    const g = gain(A); perc(g, tt, 0.001, 0.3 * (1 - i / 7), 0.02); chain(n, bp, g, out);
  }
  return { dur: 1.2, rev: 0.75 };
}

// ---- INTERRUPTOR ----
function interruptor(A, out, t) {
  for (const [dt, amp] of [[0, 1], [0.011, 0.45]]) {
    const n = noise(A, 'white', t + dt, 0.02); const bp = filt(A, 'bandpass', rng(3200, 4200), 2.5);
    const g = gain(A); perc(g, t + dt, 0.0005, 0.7 * amp, 0.006); chain(n, bp, g, out);
    const b = osc(A, 'triangle', 1150, t + dt, 0.03); const gb = gain(A); perc(gb, t + dt, 0.0005, 0.18 * amp, 0.01); chain(b, gb, out);
  }
  return { dur: 0.15, rev: 0.2 };
}

// ---- SUSURRO: ruido rosa por banco de formantes con sílabas ----
function susurro(A, out, t, o) {
  const syl = (o.syllables ?? ((Math.random() * 6) | 0) + 4);
  let dur = 0; const plan = [];
  for (let i = 0; i < syl; i++) { const d = rng(0.11, 0.24); plan.push([dur, d, pick(Object.keys(VOWELS)), Math.random() < 0.35]); dur += d + rng(0.02, 0.09); }
  const total = dur + 0.3;
  const src = noise(A, 'pink', t, total);
  const hp = filt(A, 'highpass', 350);
  src.connect(hp);
  const amp = gain(A, 0); const sum = gain(A, 1);
  const F = [0, 1, 2].map((k) => { const f = filt(A, 'bandpass', 1000, [7, 11, 13][k]); const g = gain(A, [1, 0.7, 0.4][k] * 3.2); hp.connect(f); chain(f, g, sum); return f; });
  chain(sum, amp, out);
  const sib = noise(A, 'white', t, total); const shp = filt(A, 'highpass', 5200); const sg = gain(A, 0); chain(sib, shp, sg, out);
  const shift = rng(0.92, 1.15);
  amp.gain.setValueAtTime(0, t);
  for (const [st, d, v, s] of plan) {
    const tt = t + st;
    VOWELS[v].forEach((fr, k) => F[k].frequency.setTargetAtTime(fr * shift, tt, 0.03));
    amp.gain.setTargetAtTime(rng(0.6, 1), tt, 0.025);
    amp.gain.setTargetAtTime(0, tt + d * 0.75, 0.035);
    if (s) { sg.gain.setTargetAtTime(0.18, tt - 0.04, 0.01); sg.gain.setTargetAtTime(0, tt + 0.02, 0.02); }
  }
  return { dur: total + 0.3, rev: 0.55 };
}

// ---- GRITO ----
function grito(A, out, t, o) {
  const dur = o.dur ?? 1.6;
  const f0 = (o.rate ?? 1) * rng(380, 460);
  const shaper = A.ac.createWaveShaper(); shaper.curve = softClip(4);
  const pre = gain(A, 0.5);
  const vib = osc(A, 'sine', 6.5, t, dur); const vg = gain(A, f0 * 0.04); vib.connect(vg);
  for (const det of [0, 9, -13]) {
    const s = osc(A, 'sawtooth', f0 + det, t, dur);
    s.frequency.setValueAtTime(f0 * 0.8 + det, t);
    s.frequency.linearRampToValueAtTime(f0 * 1.45 + det, t + 0.25);
    s.frequency.linearRampToValueAtTime(f0 * 1.2 + det, t + dur * 0.7);
    s.frequency.linearRampToValueAtTime(f0 * 0.7 + det, t + dur);
    vg.connect(s.frequency);
    s.connect(pre);
  }
  const breath = noise(A, 'white', t, dur); const bg = gain(A, 0.35); chain(breath, bg, pre);
  pre.connect(shaper);
  const sum = gain(A, 1);
  VOWELS.a.forEach((fr, k) => { const f = filt(A, 'bandpass', fr * 1.15, 6); const g = gain(A, [2.2, 1.6, 1][k]); chain(shaper, f, g, sum); });
  const env = gain(A); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.9, t + 0.06);
  env.gain.setValueAtTime(0.9, t + dur * 0.6); env.gain.linearRampToValueAtTime(0, t + dur);
  chain(sum, env, out);
  if (o.stinger !== false) { // golpe grave de impacto
    const b = osc(A, 'sine', 50, t, 1.8); b.frequency.setValueAtTime(70, t); b.frequency.exponentialRampToValueAtTime(30, t + 1.5);
    const gb = gain(A); perc(gb, t, 0.01, 1.3, 1.4); chain(b, gb, out);
  }
  return { dur: dur + 0.3, rev: 0.6 };
}

// ---- LATIDO ----
function latido(A, out, t, o) {
  const v = o.volume ?? 1;
  for (const [dt, amp] of [[0, 1], [0.26, 0.7]]) {
    const s = osc(A, 'sine', 55, t + dt, 0.3);
    s.frequency.setValueAtTime(68, t + dt); s.frequency.exponentialRampToValueAtTime(34, t + dt + 0.15);
    const g = gain(A); perc(g, t + dt, 0.006, amp * 1.1 * v, 0.14);
    const lp = filt(A, 'lowpass', 160); chain(s, lp, g, out);
    const n = noise(A, 'brown', t + dt, 0.1); const ln = filt(A, 'lowpass', 120); const gn = gain(A); perc(gn, t + dt, 0.004, amp * 0.6 * v, 0.06);
    chain(n, ln, gn, out);
  }
  return { dur: 0.7, rev: 0.05 };
}

// ---- ESTÁTICA DE RADIO ----
function radio_estatica(A, out, t, o) {
  const dur = o.dur ?? rng(0.35, 0.9);
  const n = noise(A, 'white', t, dur); const bp = filt(A, 'bandpass', rng(1500, 2300), 0.6);
  const am = gain(A, 0.5); const lfo = osc(A, 'square', rng(30, 90), t, dur); const lg = gain(A, 0.35); chain(lfo, lg); lg.connect(am.gain);
  const env = gain(A); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.55, t + 0.01);
  env.gain.setValueAtTime(0.55, t + dur - 0.05); env.gain.linearRampToValueAtTime(0, t + dur);
  chain(n, bp, am, env, out);
  const c = A.ac.createBufferSource(); c.buffer = A.buf.crackle; c.loop = true; c.start(t, rng(0, 1.5)); c.stop(t + dur);
  const cg = gain(A, 0.6); chain(c, filt(A, 'highpass', 900), cg, env);
  const wh = osc(A, 'sine', rng(900, 2400), t, dur); wh.frequency.linearRampToValueAtTime(rng(600, 3000), t + dur);
  const wg = gain(A, 0.025); chain(wh, wg, env);
  return { dur: dur + 0.1, rev: 0.1 };
}

// ---- PSICOFONÍA: voz formante distorsionada + barrido de estática ----
function psicofonia(A, out, t, o) {
  const words = String(o.text || 'ánima').trim().split(/\s+/).length;
  const syl = Math.min(14, Math.max(2, Math.round(words * 2.3)));
  let dur = 0.25; const plan = [];
  for (let i = 0; i < syl; i++) { const d = rng(0.13, 0.24); plan.push([dur, d, pick(Object.keys(VOWELS))]); dur += d + rng(0.01, 0.05); }
  const total = dur + 0.35;
  const f0 = rng(80, 125) * (o.rate ?? 1);
  const src = osc(A, 'sawtooth', f0, t, total);
  const jit = []; for (let i = 0; i < 32; i++) jit.push(f0 * (1 + rng(-0.06, 0.06) - i * 0.006));
  src.frequency.setValueCurveAtTime(Float32Array.from(jit), t, total);
  const breath = noise(A, 'pink', t, total); const bgain = gain(A, 0.5);
  const pre = gain(A, 1); src.connect(pre); chain(breath, bgain, pre);
  const sum = gain(A, 1);
  const F = [0, 1, 2].map((k) => { const f = filt(A, 'bandpass', 800, 8); const g = gain(A, [2.5, 1.7, 0.9][k]); chain(pre, f, g, sum); return f; });
  // modulación en anillo para el timbre "del más allá"
  const ring = gain(A, 0); const rm = osc(A, 'sine', rng(28, 45), t, total); rm.connect(ring.gain);
  const dry = gain(A, 0.6); sum.connect(ring); sum.connect(dry);
  const crush = A.ac.createWaveShaper(); crush.curve = crushCurve(10);
  const amp = gain(A, 0); ring.connect(crush); dry.connect(crush);
  const radio = filt(A, 'bandpass', 1400, 0.9);
  chain(crush, radio, amp, out);
  amp.gain.setValueAtTime(0, t);
  for (const [st, d, v] of plan) {
    const tt = t + st;
    VOWELS[v].forEach((fr, k) => F[k].frequency.setTargetAtTime(fr * 0.95, tt, 0.02));
    amp.gain.setTargetAtTime(0.9, tt, 0.02); amp.gain.setTargetAtTime(0.05, tt + d * 0.8, 0.03);
  }
  amp.gain.setTargetAtTime(0, t + dur, 0.05);
  // barrido de estática de la radio entrecortado
  const n = noise(A, 'white', t, total); const nbp = filt(A, 'bandpass', 2000, 0.5); const ng = gain(A, 0);
  chain(n, nbp, ng, out);
  for (let x = 0; x < total; x += rng(0.04, 0.09)) ng.gain.setValueAtTime(Math.random() < 0.5 ? rng(0.05, 0.28) : 0.02, t + x);
  ng.gain.setValueAtTime(0, t + total);
  return { dur: total + 0.2, rev: 0.35 };
}

// ---- PITIDO CEM ----
function cem_pitido(A, out, t, o) {
  const level = o.level ?? 3;
  const s = osc(A, 'square', (o.rate ?? 1) * (1800 + level * 220), t, 0.1);
  const lp = filt(A, 'lowpass', 5000); const g = gain(A);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.004); g.gain.setValueAtTime(0.22, t + 0.07); g.gain.linearRampToValueAtTime(0, t + 0.085);
  chain(s, lp, g, out);
  return { dur: 0.15, rev: 0.05 };
}

// ---- OBJETO CAE ----
function objeto_cae(A, out, t, o) {
  const r = o.rate ?? 1;
  const f = rng(260, 820) * r;
  const hits = [[0, 1], [rng(0.14, 0.22), 0.4], [rng(0.28, 0.36), 0.16]];
  for (const [dt, amp] of hits) {
    const tt = t + dt;
    const n = noise(A, 'white', tt, 0.06); const lp = filt(A, 'lowpass', 2600 * r); const g = gain(A); perc(g, tt, 0.001, 0.8 * amp, 0.03);
    chain(n, lp, g, out);
    for (const [ratio, dec] of [[1, 0.35], [2.32, 0.22], [3.87, 0.12], [5.13, 0.08]]) {
      const s = osc(A, 'sine', f * ratio * rng(0.98, 1.02), tt, dec * 1.6);
      const gm = gain(A); perc(gm, tt, 0.001, 0.22 * amp / ratio ** 0.4, dec); chain(s, gm, out);
    }
    const th = osc(A, 'sine', 90, tt, 0.1); const gt = gain(A); perc(gt, tt, 0.002, 0.5 * amp, 0.06); chain(th, gt, out);
  }
  return { dur: 1.0, rev: 0.4 };
}

// ---- RESPIRACIÓN ----
function respiracion(A, out, t, o) {
  const r = o.rate ?? 1;
  const inh = 0.9 / r, exh = 1.1 / r;
  for (const [st, d, fr, peak] of [[0, inh, 1300, 0.35], [inh + 0.1, exh, 700, 0.45]]) {
    const n = noise(A, 'pink', t + st, d); const bp = filt(A, 'bandpass', fr, 0.9); const bp2 = filt(A, 'peaking', fr * 2.1, 3, 5);
    const g = gain(A); g.gain.setValueAtTime(0, t + st); g.gain.linearRampToValueAtTime(peak, t + st + d * 0.45); g.gain.linearRampToValueAtTime(0, t + st + d);
    chain(n, bp, bp2, g, out);
  }
  return { dur: inh + exh + 0.2, rev: 0.15 };
}

// ---- CAMPANILLA ----
function campana(A, out, t, o) {
  const f = (o.freq ?? 1320) * (o.rate ?? 1);
  for (const [ratio, dec, amp] of [[1, 2.6, 0.5], [1.003, 2.4, 0.3], [2.0, 1.6, 0.25], [2.76, 1.1, 0.2], [5.4, 0.6, 0.1], [8.93, 0.3, 0.06]]) {
    const s = osc(A, 'sine', f * ratio, t, dec * 1.5); const g = gain(A); perc(g, t, 0.002, amp, dec); chain(s, g, out);
  }
  const n = noise(A, 'white', t, 0.02); const hp = filt(A, 'highpass', 6000); const g = gain(A); perc(g, t, 0.001, 0.2, 0.01); chain(n, hp, g, out);
  return { dur: 3.5, rev: 0.6 };
}

// ---- RISA INFANTIL ----
function risa(A, out, t, o) {
  const syl = 4 + ((Math.random() * 4) | 0);
  const f0 = rng(380, 460) * (o.rate ?? 1);
  let st = 0;
  const total = syl * 0.2 + 0.4;
  for (const delay of [0, 0.017]) { // doble voz ligeramente desfasada: coro inquietante
    const s = osc(A, 'triangle', f0, t + delay, total);
    const s2 = osc(A, 'sawtooth', f0 * 1.003, t + delay, total);
    const pre = gain(A, 0.6); s.connect(pre); const s2g = gain(A, 0.25); chain(s2, s2g, pre);
    const br = noise(A, 'pink', t + delay, total); const brg = gain(A, 0.3); chain(br, brg, pre);
    const sum = gain(A, 1);
    VOWELS.e.forEach((fr, k) => { const f = filt(A, 'bandpass', fr * 1.3, 7); const g = gain(A, [2, 1.4, 0.8][k]); chain(pre, f, g, sum); });
    const amp = gain(A, 0); chain(sum, amp, out);
    st = 0;
    for (let i = 0; i < syl; i++) {
      const tt = t + delay + st; const pf = f0 * (1 - i * 0.045) * rng(0.97, 1.03);
      s.frequency.setValueAtTime(pf * 1.12, tt); s.frequency.exponentialRampToValueAtTime(pf * 0.85, tt + 0.11);
      s2.frequency.setValueAtTime(pf * 1.12, tt); s2.frequency.exponentialRampToValueAtTime(pf * 0.85, tt + 0.11);
      amp.gain.setValueAtTime(0, tt); amp.gain.linearRampToValueAtTime((delay ? 0.5 : 0.8) * (1 - i * 0.06), tt + 0.02);
      amp.gain.setTargetAtTime(0, tt + 0.07, 0.025);
      st += rng(0.16, 0.22);
    }
  }
  return { dur: total + 0.3, rev: 0.7 };
}

// ---- TRUENO ----
function trueno(A, out, t, o) {
  const near = o.near ?? rng(0.1, 0.9);
  const dur = rng(6, 9);
  const s = A.ac.createBufferSource(); s.buffer = thunderBuffer(A.ac, dur, near);
  const lp = filt(A, 'lowpass', 220 + near * 900); const ls = filt(A, 'lowshelf', 90, 0.7, 6);
  chain(s, lp, ls, out); s.start(t);
  return { dur: dur + 0.5, rev: 0.6 };
}

// ---- CHISPAS / ZUMBIDO ELÉCTRICO (parpadeo de luces) ----
function chispa(A, out, t, o) {
  const dur = o.dur ?? rng(0.25, 0.7);
  const s = osc(A, 'sawtooth', 100, t, dur); const bp = filt(A, 'bandpass', 900, 2); const g = gain(A, 0);
  for (let x = 0; x < dur; x += rng(0.02, 0.06)) g.gain.setValueAtTime(Math.random() < 0.5 ? rng(0.05, 0.2) : 0, t + x);
  g.gain.setValueAtTime(0, t + dur);
  chain(s, bp, g, out);
  const c = A.ac.createBufferSource(); c.buffer = A.buf.crackle; c.start(t, rng(0, 1.5)); c.stop(t + dur);
  const cg = gain(A, 0.5); chain(c, filt(A, 'highpass', 1500), cg, out);
  return { dur: dur + 0.1, rev: 0.2 };
}

// ---- GOTA (goteras) ----
function gota(A, out, t, o) {
  const f = rng(900, 2200);
  const s = osc(A, 'sine', f, t, 0.12); s.frequency.setValueAtTime(f * 0.7, t); s.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.05);
  const g = gain(A); perc(g, t, 0.001, 0.22 * (o.volume ?? 1), 0.04); chain(s, g, out);
  return { dur: 0.2, rev: 0.5 };
}

// ---- CRUJIDO DE LA CASA (asentamiento de la madera) ----
function casa_cruje(A, out, t, o) {
  const dur = rng(0.4, 1.1);
  const s = A.ac.createBufferSource(); s.buffer = creakBuffer(A.ac, dur, { base: rng(50, 110), wobble: 0.6, rough: 0.5 });
  const bp = filt(A, 'bandpass', rng(250, 600), 1.6); const g = gain(A, 0.9);
  chain(s, bp, g, out); s.start(t);
  return { dur: dur + 0.2, rev: 0.6 };
}

// ---- NOTA (música procedural del menú: piano/campana suave) ----
function nota(A, out, t, o) {
  const f = o.freq ?? 220;
  for (const [ratio, dec, amp, type] of [[1, 3.8, 0.35, 'triangle'], [2, 2.2, 0.12, 'sine'], [3.01, 1.2, 0.05, 'sine'], [0.5, 4.5, 0.12, 'sine']]) {
    const s = osc(A, type, f * ratio, t, dec * 1.3);
    const g = gain(A); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.012); g.gain.setTargetAtTime(0, t + 0.012, dec / 4);
    const lp = filt(A, 'lowpass', 2400); chain(s, lp, g, out);
  }
  return { dur: 5.5, rev: 0.85 };
}

// ---- GOLPE (disonancia de impacto, al ver al espíritu) ----
function golpe(A, out, t) {
  const freqs = [55, 58.3, 82.4, 116.5, 155.6];
  for (const f of freqs) {
    const s = osc(A, 'sawtooth', f, t, 3); const lp = filt(A, 'lowpass', 1400); lp.frequency.setTargetAtTime(200, t + 0.05, 0.6);
    const g = gain(A); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.02); g.gain.setTargetAtTime(0, t + 0.2, 0.7);
    chain(s, lp, g, out);
  }
  const b = osc(A, 'sine', 40, t, 2.5); const gb = gain(A); perc(gb, t, 0.01, 1, 1.8); chain(b, gb, out);
  return { dur: 3.2, rev: 0.7 };
}

export const SOUNDS = {
  pasos, puerta_cruje, portazo, interruptor, susurro, grito, latido, radio_estatica, psicofonia,
  cem_pitido, objeto_cae, respiracion, campana, risa, trueno, chispa, gota, casa_cruje, nota, golpe,
  lluvia: gota, // 'lluvia' como sonido puntual: una gota; el bucle continuo se gestiona aparte
};

// Motor de audio procedural (WebAudio puro, sin archivos).
// - Espacialización HRTF con PannerNode; el oyente sigue a ctx.camera.
// - Reverb por convolución con impulsos sintéticos distintos dentro (piedra) y fuera (valle abierto).
// - Ambiente continuo: lluvia por capas (siseo, gotas, tejado), viento con ráfagas, drones de tensión, truenos.
import * as THREE from 'three';
import { noiseBuffer, impulseResponse, rainBuffer, crackleBuffer, rng, pick } from './dsp.js';
import { SOUNDS } from './sounds.js';

const STUB = { play() {}, loop() { return { stop() {}, setVolume() {}, setPos() {} }; }, setListener() {}, update() {}, resume() {} };

export function createAudio(ctx) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { ctx.audio = STUB; return STUB; }
  const ac = new AC({ latencyHint: 'interactive' });

  // ---------- Buses ----------
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.25;
  const master = ac.createGain(); master.gain.value = ctx.settings.volume ?? 0.8;
  master.connect(comp); comp.connect(ac.destination);
  const sfx = ac.createGain(); sfx.connect(master);
  const amb = ac.createGain(); amb.gain.value = 0; amb.connect(master); // sube con fundido al arrancar
  const music = ac.createGain(); music.gain.value = 0.9; music.connect(master);

  const revSend = ac.createGain();
  const revInSend = ac.createGain(), revOutSend = ac.createGain();
  const revIn = ac.createConvolver(), revOut = ac.createConvolver();
  revIn.buffer = impulseResponse(ac, { dur: 2.4, rt60: 1.7, damp: 0.9, predelay: 0.006,
    early: [[0.011, 0.6], [0.017, 0.45], [0.023, 0.5], [0.031, 0.35], [0.043, 0.3], [0.057, 0.25], [0.071, 0.2]] });
  revOut.buffer = impulseResponse(ac, { dur: 4.5, rt60: 3.4, damp: 0.98, predelay: 0.03, gain: 0.6,
    early: [[0.21, 0.25], [0.48, 0.15], [0.83, 0.1]] });
  revSend.connect(revInSend); revSend.connect(revOutSend);
  revInSend.connect(revIn); revOutSend.connect(revOut);
  const revReturn = ac.createGain(); revReturn.gain.value = 0.55;
  revIn.connect(revReturn); revOut.connect(revReturn); revReturn.connect(master);

  // ---------- Buffers compartidos ----------
  const buf = {
    white: noiseBuffer(ac, 2, 'white'),
    pink: noiseBuffer(ac, 3, 'pink'),
    brown: noiseBuffer(ac, 3, 'brown'),
    crackle: crackleBuffer(ac, 2, 70),
  };
  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3(), camPos = new THREE.Vector3();
  const lastPlayed = new Map();

  const A = {
    ac, buf,
    insideAt(pos) { return !!(pos && ctx.world?.roomAt?.(pos)); },
  };

  // ---------- Voz espacial ----------
  function makePanner(pos) {
    const p = ac.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = 1.4; p.rolloffFactor = 1.25; p.maxDistance = 60;
    setPannerPos(p, pos);
    return p;
  }
  function setPannerPos(p, pos) {
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y, pos.z);
  }
  // Oclusión simple: si fuente y oyente están en estancias distintas (o dentro/fuera), se filtra.
  function occlusion(pos) {
    if (!pos || !ctx.world?.roomAt) return 1;
    const a = ctx.world.roomAt(pos), b = ctx.world.roomAt(camPos);
    if (a === b) return 1;
    if (!a || !b) return 0.25; // dentro ↔ fuera, muros de granito
    return 0.5;
  }

  function play(name, o = {}) {
    const fn = SOUNDS[name];
    if (!fn || ac.state === 'closed') return;
    try {
      lastPlayed.set(name, ac.currentTime);
      const t = ac.currentTime + 0.005 + (o.delay ?? 0);
      const out = ac.createGain(); out.gain.value = (o.volume ?? 1);
      let tail = out;
      let occ = 1;
      if (o.pos) {
        occ = occlusion(o.pos);
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = occ >= 1 ? 20000 : 400 + occ * 2400;
        const pan = makePanner(o.pos);
        out.connect(lp); lp.connect(pan); tail = pan;
      }
      const dry = ac.createGain(); dry.gain.value = o.pos ? 1 : 1;
      tail.connect(dry); dry.connect(o.bus === 'music' ? music : sfx);
      const send = ac.createGain();
      tail.connect(send); send.connect(revSend);
      const res = fn(A, out, t, o) || { dur: 1, rev: 0.3 };
      send.gain.value = (o.reverb ?? res.rev) * (occ < 1 ? 1.4 : 1);
      setTimeout(() => { try { out.disconnect(); tail.disconnect(); dry.disconnect(); send.disconnect(); } catch {} }, (res.dur + 2.5 + (o.delay ?? 0)) * 1000);
      return res;
    } catch (e) { console.warn('[audio]', name, e); }
  }

  // ---------- Bucles ----------
  function loop(name, o = {}) {
    let vol = o.volume ?? 1;
    let pos = o.pos ? o.pos.clone?.() ?? o.pos : null;
    let stopped = false;
    const out = ac.createGain(); out.gain.value = 0;
    let pan = null;
    if (pos) { pan = makePanner(pos); out.connect(pan); pan.connect(sfx); } else out.connect(name === 'drone' ? music : amb);
    const nodes = [];
    out.gain.setTargetAtTime(vol, ac.currentTime, 0.15);
    let timer = null;
    if (name === 'lluvia') {
      const s = ac.createBufferSource(); s.buffer = rain.bufA; s.loop = true; s.start();
      const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 400; s.connect(f); f.connect(out); nodes.push(s);
    } else if (name === 'radio_estatica' || name === 'zumbido') {
      const s = ac.createBufferSource(); s.buffer = buf.white; s.loop = true; s.start();
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = name === 'zumbido' ? 120 : 1800; bp.Q.value = name === 'zumbido' ? 8 : 0.5;
      const g = ac.createGain(); g.gain.value = 0.35; s.connect(bp); bp.connect(g); g.connect(out);
      const c = ac.createBufferSource(); c.buffer = buf.crackle; c.loop = true; c.start(); const cg = ac.createGain(); cg.gain.value = 0.5; c.connect(cg); cg.connect(out);
      nodes.push(s, c);
      if (name === 'radio_estatica') {
        // barrido: la "spirit box" salta de emisora cada ~100 ms
        timer = setInterval(() => { const t = ac.currentTime; bp.frequency.setTargetAtTime(rng(900, 2600), t, 0.01); g.gain.setTargetAtTime(rng(0.15, 0.5), t, 0.01); }, 110);
      }
    } else if (SOUNDS[name]) {
      // bucle de un sonido puntual con repetición
      const period = { latido: 0.85, respiracion: 2.6, pasos: 0.5 }[name] ?? 1.5;
      const fire = () => { if (!stopped) { const fn = SOUNDS[name]; const t = ac.currentTime + 0.01; try { fn(A, out, t, { ...o, volume: 1, pos }); } catch {} } };
      fire(); timer = setInterval(fire, period * 1000);
    }
    return {
      stop(fade = 0.3) {
        if (stopped) return; stopped = true; if (timer) clearInterval(timer);
        out.gain.setTargetAtTime(0, ac.currentTime, fade / 3);
        setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch {} } try { out.disconnect(); pan?.disconnect(); } catch {} }, fade * 1000 + 600);
      },
      setVolume(v) { vol = v; out.gain.setTargetAtTime(v, ac.currentTime, 0.08); },
      setPos(v) { if (pan && v) setPannerPos(pan, v); },
    };
  }

  // ---------- Ambiente: lluvia, tejado, viento ----------
  const rain = {
    bufA: rainBuffer(ac, 5.3, { dropsPerSec: 1100, hiss: 0.45 }),
    bufRoof: rainBuffer(ac, 4.1, { dropsPerSec: 260, tauMin: 0.002, tauMax: 0.009, hiss: 0.18, heavyDrops: 0.12 }),
  };
  const amb_ = {};
  {
    const s = ac.createBufferSource(); s.buffer = rain.bufA; s.loop = true;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 250;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 11000;
    const g = ac.createGain(); g.gain.value = 0.55;
    s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(amb); s.start();
    // capa grave: lluvia sobre la vegetación y el empedrado
    const s2 = ac.createBufferSource(); s2.buffer = buf.pink; s2.loop = true;
    const lp2 = ac.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 700;
    const g2 = ac.createGain(); g2.gain.value = 0.3; s2.connect(lp2); lp2.connect(g2); g2.connect(amb); s2.start();
    // tejado de pizarra: golpes graves y densos, sólo dentro
    const r = ac.createBufferSource(); r.buffer = rain.bufRoof; r.loop = true; r.playbackRate.value = 0.55;
    const rlp = ac.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 650;
    const rpk = ac.createBiquadFilter(); rpk.type = 'peaking'; rpk.frequency.value = 220; rpk.Q.value = 1.2; rpk.gain.value = 6;
    const rg = ac.createGain(); rg.gain.value = 0;
    r.connect(rlp); rlp.connect(rpk); rpk.connect(rg); rg.connect(amb); r.start();
    // viento: ruido marrón con banda móvil + silbido estrecho por rendijas
    const w = ac.createBufferSource(); w.buffer = buf.brown; w.loop = true;
    const wbp = ac.createBiquadFilter(); wbp.type = 'bandpass'; wbp.frequency.value = 300; wbp.Q.value = 0.8;
    const wg = ac.createGain(); wg.gain.value = 0.3; w.connect(wbp); wbp.connect(wg); wg.connect(amb); w.start();
    const wh = ac.createBufferSource(); wh.buffer = buf.pink; wh.loop = true; wh.playbackRate.value = 0.9;
    const whbp = ac.createBiquadFilter(); whbp.type = 'bandpass'; whbp.frequency.value = 800; whbp.Q.value = 22;
    const whg = ac.createGain(); whg.gain.value = 0; wh.connect(whbp); whbp.connect(whg); whg.connect(amb); wh.start();
    Object.assign(amb_, { rainLp: lp, rainG: g, lowG: g2, lowLp: lp2, roofG: rg, windBp: wbp, windG: wg, whistleBp: whbp, whistleG: whg });
  }

  // ---------- Dron de tensión ----------
  const drone = (() => {
    const out = ac.createGain(); out.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 2;
    const trem = ac.createGain(); trem.gain.value = 1;
    lp.connect(trem); trem.connect(out); out.connect(music);
    const send = ac.createGain(); send.gain.value = 0.5; out.connect(send); send.connect(revSend);
    const voices = [];
    const notes = [[36.71, 'sawtooth', 0.22], [36.9, 'sawtooth', 0.18], [55.0, 'sawtooth', 0.14], [73.42, 'triangle', 0.12], [27.5, 'sine', 0.5]];
    for (const [f, type, a] of notes) {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f; const g = ac.createGain(); g.gain.value = a;
      o.connect(g); g.connect(lp); o.start(); voices.push(o);
    }
    // disonancias que entran con la tensión (segunda menor, tritono)
    const diss = [[77.78, 0], [103.83, 0], [155.56, 0]].map(([f]) => {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ac.createGain(); g.gain.value = 0;
      o.connect(g); g.connect(lp); o.start(); return g;
    });
    // trémolo (pulsos en cacería)
    const lfo = ac.createOscillator(); lfo.frequency.value = 2.3; const lfoG = ac.createGain(); lfoG.gain.value = 0;
    lfo.connect(lfoG); lfoG.connect(trem.gain); lfo.start();
    // respiración lenta del pad
    const slow = ac.createOscillator(); slow.frequency.value = 0.06; const slowG = ac.createGain(); slowG.gain.value = 60;
    slow.connect(slowG); slowG.connect(lp.frequency); slow.start();
    let tension = 0;
    return {
      set(v, level = 0.35) {
        tension = v; const t = ac.currentTime;
        out.gain.setTargetAtTime(level * (0.5 + v * 0.8), t, 1.2);
        lp.frequency.setTargetAtTime(140 + v * 900, t, 1.5);
        diss.forEach((g, i) => g.gain.setTargetAtTime(Math.max(0, v - 0.25 - i * 0.2) * 0.12, t, 1.2));
        lfoG.gain.setTargetAtTime(v > 0.8 ? 0.45 : 0, t, 0.3);
      },
      get tension() { return tension; },
    };
  })();

  // ---------- Estado / eventos ----------
  let hunting = false, heart = null, radioLoop = null;
  let thunderT = rng(5, 12), menuNoteT = 2, settleT = rng(15, 30), dripT = rng(3, 8), breathT = 0;
  let externalLightning = false;
  let insideMix = 0;
  const SCALE = [146.83, 174.61, 220, 261.63, 293.66, 329.63, 349.23, 440, 523.25]; // re menor
  let menuPhrase = 0;

  function thunder(near = rng(0.15, 0.9), delay = 0) {
    play('trueno', { near, delay, volume: 0.5 + near * 0.7 });
  }

  const bus = ctx.bus;
  bus.on('ghost:hunt:start', () => {
    hunting = true;
    if (!heart) heart = loop('latido', { volume: 0.55 });
    play('golpe', { volume: 0.5 });
  });
  bus.on('ghost:hunt:end', () => { hunting = false; heart?.stop(1.5); heart = null; });
  bus.on('ghost:voice', (d) => { play('psicofonia', { pos: d?.pos, text: d?.text, volume: 1.1 }); });
  bus.on('lights:flicker', (d) => { if (Math.random() < 0.7) play('chispa', { pos: d?.pos, volume: 0.5 + (d?.amount ?? 0.5) * 0.5 }); });
  bus.on('ghost:visible', (d) => { if (d?.on) play('golpe', { volume: 0.7 }); });
  bus.on('player:died', () => {
    hunting = false; heart?.stop(0.1); heart = null;
    play('grito', { volume: 0.9 });
  });
  bus.on('weather:lightning', (d) => { externalLightning = true; const dist = d?.distance ?? rng(300, 3000); thunder(Math.max(0.05, 1 - dist / 3000), dist / 343); });
  // Sonidos de interacción del fantasma: sólo si nadie más los reprodujo (evita duplicados con MUNDO/EQUIPO).
  bus.on('ghost:interact', (d) => {
    const map = { puerta: 'puerta_cruje', luz: 'interruptor', objeto: 'objeto_cae' };
    const name = map[d?.kind]; if (!name) return;
    const t0 = ac.currentTime;
    setTimeout(() => { if ((lastPlayed.get(name) ?? -1) < t0 - 0.05) play(name, { pos: d.pos }); }, 60);
  });
  bus.on('player:ask', () => { play('radio_estatica', { dur: 0.25, volume: 0.6 }); });
  bus.on('radio:on', () => { radioLoop ??= loop('radio_estatica', { volume: 0.25 }); });
  bus.on('radio:off', () => { radioLoop?.stop(); radioLoop = null; });
  bus.on('state', ({ state }) => {
    if (state === 'menu') { hunting = false; heart?.stop(); heart = null; radioLoop?.stop(); radioLoop = null; }
  });

  // Reanudar el contexto en el primer gesto del usuario
  const resume = () => { if (ac.state === 'suspended') ac.resume().catch(() => {}); };
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, resume, { capture: true });
  resume();
  amb.gain.setTargetAtTime(0.9, ac.currentTime + 0.3, 1.5);

  function setListener() {
    const cam = ctx.camera; if (!cam) return;
    cam.updateMatrixWorld();
    cam.getWorldPosition(camPos);
    cam.getWorldDirection(fwd);
    up.set(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(_q));
    const L = ac.listener;
    if (L.positionX) {
      L.positionX.value = camPos.x; L.positionY.value = camPos.y; L.positionZ.value = camPos.z;
      L.forwardX.value = fwd.x; L.forwardY.value = fwd.y; L.forwardZ.value = fwd.z;
      L.upX.value = up.x; L.upY.value = up.y; L.upZ.value = up.z;
    } else { L.setPosition(camPos.x, camPos.y, camPos.z); L.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
  }
  const _q = new THREE.Quaternion();

  let windPhase = rng(0, 100);
  function update(dt) {
    if (ac.state !== 'running') return;
    const t = ac.currentTime;
    setListener();
    // volumen maestro (ajustes) y atenuación en pausa
    const paused = ctx.state === 'paused';
    master.gain.setTargetAtTime((ctx.settings.volume ?? 0.8) * (paused ? 0.45 : 1), t, 0.1);
    sfx.gain.setTargetAtTime(paused ? 0.3 : 1, t, 0.1);

    // dentro / fuera
    const inside = A.insideAt(camPos) ? 1 : 0;
    insideMix += (inside - insideMix) * Math.min(1, dt * 2.5);
    const k = insideMix;
    amb_.rainLp.frequency.setTargetAtTime(11000 * (1 - k) + 900 * k, t, 0.1);
    amb_.rainG.gain.setTargetAtTime(0.55 * (1 - k) + 0.22 * k, t, 0.1);
    amb_.lowG.gain.setTargetAtTime(0.3 * (1 - k) + 0.12 * k, t, 0.1);
    amb_.roofG.gain.setTargetAtTime(0.65 * k, t, 0.1);
    revInSend.gain.setTargetAtTime(k, t, 0.1);
    revOutSend.gain.setTargetAtTime(1 - k, t, 0.1);

    // viento con ráfagas (suma de senos lentos)
    windPhase += dt;
    const gust = 0.5 + 0.3 * Math.sin(windPhase * 0.13) + 0.2 * Math.sin(windPhase * 0.37 + 1.3) + 0.12 * Math.sin(windPhase * 1.1);
    amb_.windBp.frequency.setTargetAtTime(180 + gust * 380, t, 0.3);
    amb_.windG.gain.setTargetAtTime((0.12 + gust * 0.32) * (1 - k * 0.6), t, 0.3);
    amb_.whistleBp.frequency.setTargetAtTime(620 + gust * 520, t, 0.4);
    amb_.whistleG.gain.setTargetAtTime(Math.max(0, gust - 0.6) * 0.5 * (0.3 + k * 0.7), t, 0.4);

    // dron: tensión según estado, cordura y cacería
    const st = ctx.state;
    let tension = 0.12, level = 0.28;
    if (st === 'menu') { tension = 0.08; level = 0.3; }
    else if (st === 'playing' || st === 'paused') {
      const san = ctx.player?.sanity ?? 100;
      tension = 0.15 + (1 - san / 100) * 0.45 + (inside ? 0.08 : 0);
      if (hunting) tension = 1;
      level = hunting ? 0.55 : 0.3;
    } else if (st === 'dead' || st === 'results') { tension = 0.3; level = 0.15; }
    if (Math.abs(drone.tension - tension) > 0.02 || !drone._init) { drone.set(tension, level); drone._init = true; }
    if (heart) heart.setVolume(0.5);

    // truenos
    if (!externalLightning) {
      thunderT -= dt;
      if (thunderT <= 0) {
        thunderT = rng(22, 55);
        const near = rng(0.1, 0.95);
        const delay = (1 - near) * 4;
        bus.emit('weather:thunder', { near, delay });
        thunder(near, delay);
      }
    }

    // música del menú: notas sueltas en re menor, frases de 3-5 notas
    if (st === 'menu') {
      menuNoteT -= dt;
      if (menuNoteT <= 0) {
        menuPhrase = (menuPhrase + 1) % 5;
        const f = pick(SCALE) * (Math.random() < 0.25 ? 0.5 : 1);
        play('nota', { freq: f, volume: 0.35, bus: 'music', reverb: 0.9 });
        if (Math.random() < 0.3) play('nota', { freq: f * 1.5, volume: 0.15, bus: 'music', delay: 0.02, reverb: 0.9 });
        menuNoteT = menuPhrase === 0 ? rng(5, 8) : rng(1.4, 2.8);
      }
    }

    // ambiente de la casa durante la investigación
    if (st === 'playing') {
      settleT -= dt;
      if (settleT <= 0) {
        settleT = rng(18, 45);
        tmp.set(camPos.x + rng(-8, 8), camPos.y + rng(-1, 3), camPos.z + rng(-8, 8));
        if (A.insideAt(camPos)) play('casa_cruje', { pos: tmp, volume: rng(0.25, 0.6) });
      }
      dripT -= dt;
      if (dripT <= 0) {
        dripT = rng(2, 9);
        if (inside) { tmp.set(camPos.x + rng(-4, 4), camPos.y - 1.4, camPos.z + rng(-4, 4)); play('gota', { pos: tmp, volume: rng(0.3, 0.8) }); }
      }
      // jadeo tras correr / con la cordura muy baja
      breathT -= dt;
      const pl = ctx.player;
      if (breathT <= 0 && pl && (pl.stamina < 0.25 || (pl.sanity < 25 && Math.random() < 0.3))) {
        breathT = pl.stamina < 0.25 ? 1.6 : rng(6, 12);
        play('respiracion', { volume: 0.35, rate: pl.stamina < 0.25 ? 1.6 : 1 });
      } else if (breathT <= 0) breathT = 2;
    }
  }

  const api = { play, loop, setListener, update, resume, context: ac, get hunting() { return hunting; } };
  ctx.audio = api;
  return api;
}

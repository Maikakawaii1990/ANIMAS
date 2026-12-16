// HUD en partida, menú radial de la radio, diario y monitor de la furgoneta.
import { h } from './menu.js';
import { EVIDENCE, GHOST_TYPES, RADIO_QUESTIONS, DEFAULT_OBJECTIVES, CASE, evidenceName } from './data.js';

const TORCH_SVG = `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 13h9l3-2v10l-3-2H4z"/><path d="M7 13v6M10 13v6"/><g class="beam" stroke-width="1.1" opacity=".9"><path d="M19 12l9-4M19 16h10M19 20l9 4"/></g></svg>`;

function itemName(s) {
  if (!s) return '';
  if (typeof s === 'string') return s;
  return s.name ?? s.label ?? s.nombre ?? s.id ?? '';
}
const asText = (v) => (Array.isArray(v) ? v.join(' ') : v ?? '');

// ======================= HUD =======================
export function createHUD(ui) {
  const { ctx, root } = ui;
  const el = h(`<div class="layer hud">
    <div class="huntvig"></div>
    <div class="xh"></div>
    <div class="ilabel"><kbd>E</kbd><span></span></div>
    <div class="toasts"></div>
    <div class="card"><div class="c1"></div><div class="c2"></div><div class="c3"></div></div>
    <div class="subs"></div>
    <div class="stam"><i></i></div>
    <div class="torch">${TORCH_SVG}<span>Linterna</span></div>
    <div class="slots">${[0, 1, 2].map((i) => `<div class="slot"><div class="k"><span>${i + 1}</span><i></i></div><div class="nm"></div></div>`).join('')}</div>
    <div class="keys"><span><kbd>J</kbd>Diario</span><span><kbd>F</kbd>Linterna</span><span><kbd>V</kbd>Radio</span><span><kbd>Q</kbd>Soltar</span><span><kbd>Esc</kbd>Pausa</span></div>
  </div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const xh = $('.xh'), il = $('.ilabel'), ilt = il.querySelector('span'), stam = $('.stam'), stamI = stam.querySelector('i');
  const torch = $('.torch'), slots = [...el.querySelectorAll('.slot')], toasts = $('.toasts'), subs = $('.subs'), card = $('.card'), vig = $('.huntvig'), keys = $('.keys');
  let lastLabel = null, slotSig = '', stamShow = 0, pollT = 0;

  function renderSlots() {
    const eq = ctx.equipment; if (!eq) return;
    const arr = eq.slots || [];
    const sig = arr.map(itemName).join('|') + '#' + eq.active;
    if (sig === slotSig) return; slotSig = sig;
    slots.forEach((s, i) => {
      const n = itemName(arr[i]);
      s.classList.toggle('empty', !n); s.classList.toggle('act', i === eq.active);
      s.querySelector('.nm').textContent = n || 'Vacío';
      s.querySelector('i').textContent = i === eq.active ? '●' : '';
    });
  }
  ctx.bus.on('equipment:changed', () => { slotSig = ''; renderSlots(); });

  function notify(text, sub = '', dur = 4.5) {
    const t = h(`<div class="toast">${sub ? `<small>${sub}</small>` : ''}<span></span></div>`);
    t.querySelector('span').textContent = text;
    toasts.appendChild(t);
    while (toasts.children.length > 4) toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 650); }, dur * 1000);
  }
  function subtitle(text, who = '', kind = '', dur = 4) {
    if (ctx.settings.subtitles === false) return;
    const s = h(`<div class="sub ${kind}">${who ? `<em>${who}</em>` : ''}<span></span></div>`);
    s.querySelector('span').textContent = text;
    subs.appendChild(s);
    while (subs.children.length > 2) subs.firstChild.remove();
    setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 650); }, dur * 1000);
  }
  function titleCard(a, b, c) {
    card.querySelector('.c1').textContent = a; card.querySelector('.c2').textContent = b; card.querySelector('.c3').textContent = c;
    card.classList.remove('on'); void card.offsetWidth; card.classList.add('on');
    setTimeout(() => card.classList.remove('on'), 7000);
    keys.classList.remove('off'); clearTimeout(keys._t); keys._t = setTimeout(() => keys.classList.add('off'), 16000);
  }

  ctx.bus.on('ghost:voice', (d) => subtitle(`«${d?.text ?? '…'}»`, 'Psicofonía', 'ghost', 5));
  ctx.bus.on('player:ask', (d) => subtitle(d?.text ?? '', 'Tú', '', 3));
  ctx.bus.on('ui:notify', (d) => notify(d?.text ?? '', d?.sub ?? '', d?.dur ?? 4.5));
  ctx.bus.on('ui:subtitle', (d) => subtitle(d?.text ?? '', d?.who ?? '', d?.kind ?? '', d?.dur ?? 4));

  function update(dt) {
    const p = ctx.player;
    const label = p?.focusLabel || '';
    if (label !== lastLabel) { lastLabel = label; il.classList.toggle('on', !!label); if (label) ilt.textContent = label; xh.classList.toggle('focus', !!label); }
    // aguante: sólo visible al correr o recuperándose
    const s = p?.stamina ?? 1;
    if (p?.sprinting || s < 0.98) stamShow = 1.2; else stamShow -= dt;
    stam.classList.toggle('on', stamShow > 0);
    stamI.style.transform = `scaleX(${s.toFixed(3)})`;
    stam.classList.toggle('low', s < 0.25);
    torch.classList.toggle('on', !!ctx.equipment?.flashlightOn);
    vig.classList.toggle('on', !!ctx.ghost?.hunting && ctx.state === 'playing');
    pollT -= dt; if (pollT <= 0) { pollT = 0.25; renderSlots(); }
  }
  return {
    el, update, notify, subtitle, titleCard,
    show() { el.classList.add('on'); slotSig = ''; renderSlots(); },
    hide() { el.classList.remove('on'); },
  };
}

// ======================= RADIO (menú radial) =======================
export function createRadial(ui) {
  const { ctx, root } = ui;
  const n = RADIO_QUESTIONS.length;
  const el = h(`<div class="layer radial"><div class="ring">
    <div class="needle"></div>
    ${RADIO_QUESTIONS.map((q, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return `<div class="opt" style="transform:translate(${(Math.cos(a) * 10.5).toFixed(2)}em, calc(${(Math.sin(a) * 10.5).toFixed(2)}em - 50%))">${q}</div>`; }).join('')}
    <div class="hub">Radio<b>¿…?</b>Suelta V</div>
  </div></div>`);
  root.appendChild(el);
  const opts = [...el.querySelectorAll('.opt')], needle = el.querySelector('.needle'), hubB = el.querySelector('.hub b');
  let open = false, vx = 0, vy = 0, sel = -1;
  function setSel(i) {
    if (i === sel) return; sel = i;
    opts.forEach((o, k) => o.classList.toggle('sel', k === i));
    hubB.textContent = i < 0 ? '¿…?' : `${i + 1}/${n}`;
    if (i >= 0) ctx.audio?.play('interruptor', { volume: 0.25 });
  }
  return {
    get open() { return open; },
    show() { open = true; vx = vy = 0; setSel(-1); needle.style.opacity = 0; el.classList.add('on'); ctx.audio?.play('radio_estatica', { dur: 0.2, volume: 0.4 }); },
    hide(ask) {
      if (!open) return; open = false; el.classList.remove('on');
      if (ask && sel >= 0) { ctx.bus.emit('player:ask', { text: RADIO_QUESTIONS[sel] }); }
    },
    select(i) { setSel(i); },
    update() {
      if (!open) return;
      vx += ctx.input.mouse.dx; vy += ctx.input.mouse.dy;
      const len = Math.hypot(vx, vy);
      if (len > 90) { vx *= 90 / len; vy *= 90 / len; }
      if (len > 22) {
        const a = Math.atan2(vy, vx) + Math.PI / 2;
        const i = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;
        setSel(i);
        needle.style.opacity = 1; needle.style.transform = `rotate(${Math.atan2(vy, vx) - Math.PI / 2}rad)`;
      }
    },
  };
}

// ======================= DIARIO =======================
export function createJournal(ui) {
  const { ctx, root } = ui;
  const state = new Map(EVIDENCE.map((e) => [e.id, 0])); // 0 nada · 1 confirmada · 2 descartada
  let guess = null, hover = null;
  const el = h(`<div class="layer journal catch"><div class="book">
    <div class="close caps"><kbd>J</kbd> Cerrar diario</div>
    <div class="tape" style="left:-1.5em;top:2em;transform:rotate(-38deg)"></div>
    <div class="tape" style="right:-1.5em;bottom:2em;transform:rotate(-38deg)"></div>
    <div class="page l"><div class="lines"></div>
      <h4>Pruebas <small>${CASE.expediente}</small></h4>
      <div class="hint">Un clic: confirmada. Dos: descartada. Tres: en blanco.</div>
      <div class="evlist">${EVIDENCE.map((e) => `<button class="ev" data-id="${e.id}"><span class="box"></span><span class="t">${e.name}</span><span class="tool">${e.tool ?? ''}</span></button>`).join('')}</div>
      <div class="guessbox"><div class="lbl">Entidad sospechada</div><div class="val none">— sin determinar —</div></div>
      <div class="meta"><span>${CASE.lugar}</span><span class="pg">Pág. 1</span></div>
    </div>
    <div class="page r"><div class="lines"></div>
      <h4>Entidades <small class="count"></small></h4>
      <div class="hint">Las tachadas no encajan con lo anotado. Clic para señalar a la sospechosa.</div>
      <div class="ghosts">${GHOST_TYPES.map((g) => `<button class="gh" data-id="${g.id}"><span>${g.name}</span><small>${(g.evidence || []).map(evidenceName).join(' · ')}</small></button>`).join('')}</div>
      <div class="ghdesc empty">Pasa el ratón por un nombre para leer lo que se sabe de él.</div>
      <div class="meta"><span>Asociación Galega de Investigación Psicofónica</span><span>Pág. 2</span></div>
    </div>
  </div></div>`);
  root.appendChild(el);
  const desc = el.querySelector('.ghdesc'), gval = el.querySelector('.guessbox .val'), count = el.querySelector('.count');

  function possible(g) {
    const ev = g.evidence || [];
    for (const [id, s] of state) { if (s === 1 && !ev.includes(id)) return false; if (s === 2 && ev.includes(id)) return false; }
    return true;
  }
  function render() {
    for (const b of el.querySelectorAll('.ev')) { const s = state.get(b.dataset.id); b.classList.toggle('yes', s === 1); b.classList.toggle('no', s === 2); }
    let c = 0;
    for (const b of el.querySelectorAll('.gh')) {
      const g = GHOST_TYPES.find((x) => x.id === b.dataset.id); const ok = possible(g); if (ok) c++;
      b.classList.toggle('out', !ok); b.classList.toggle('sel', guess === g.id);
    }
    count.textContent = `${c} de ${GHOST_TYPES.length} posibles`;
    const gt = GHOST_TYPES.find((x) => x.id === guess);
    gval.textContent = gt ? gt.name : '— sin determinar —'; gval.classList.toggle('none', !gt);
    showDesc(hover ?? guess);
  }
  function showDesc(id) {
    const g = GHOST_TYPES.find((x) => x.id === id);
    if (!g) { desc.className = 'ghdesc empty'; desc.textContent = 'Pasa el ratón por un nombre para leer lo que se sabe de él.'; return; }
    desc.className = 'ghdesc';
    desc.innerHTML = `<h5></h5><p class="d"></p><div class="sw"><div><b>Fortaleza</b><span class="s"></span></div><div><b>Debilidad</b><span class="w"></span></div></div><div class="evs"></div>`;
    desc.querySelector('h5').textContent = g.name;
    desc.querySelector('.d').textContent = asText(g.description);
    desc.querySelector('.s').textContent = asText(g.strengths) || '—';
    desc.querySelector('.w').textContent = asText(g.weaknesses) || '—';
    desc.querySelector('.evs').textContent = 'Pruebas: ' + (g.evidence || []).map(evidenceName).join(' · ');
  }
  function commit() {
    const yes = new Set([...state].filter(([, s]) => s === 1).map(([id]) => id));
    const no = new Set([...state].filter(([, s]) => s === 2).map(([id]) => id));
    if (ctx.round) { ctx.round.journalEvidence = yes; ctx.round.journalDiscarded = no; ctx.round.guessedType = guess; }
    ctx.bus.emit('journal:changed', { evidence: yes, discarded: no, guess });
  }
  el.addEventListener('click', (e) => {
    const ev = e.target.closest('.ev'), gh = e.target.closest('.gh');
    if (ev) { state.set(ev.dataset.id, (state.get(ev.dataset.id) + 1) % 3); ctx.audio?.play('interruptor', { volume: 0.2, rate: 1.6 }); }
    else if (gh) { guess = guess === gh.dataset.id ? null : gh.dataset.id; ctx.audio?.play('interruptor', { volume: 0.2, rate: 1.6 }); }
    else if (!e.target.closest('.book')) { ui.closeJournal(); return; }
    else return;
    render(); commit();
  });
  el.addEventListener('mouseover', (e) => { const gh = e.target.closest('.gh'); const id = gh?.dataset.id ?? null; if (id !== hover) { hover = id; showDesc(hover ?? guess); } });
  el.addEventListener('mouseleave', () => { hover = null; showDesc(guess); });

  return {
    el,
    get isOpen() { return el.classList.contains('on'); },
    show() { el.classList.add('on'); render(); ctx.audio?.play('objeto_cae', { volume: 0.05, rate: 0.5 }); },
    hide() { el.classList.remove('on'); },
    reset() { for (const k of state.keys()) state.set(k, 0); guess = null; hover = null; render(); },
    set(id, s) { state.set(id, s); render(); commit(); },
    setGuess(id) { guess = id; render(); commit(); },
  };
}

// ======================= MONITOR DE LA FURGONETA =======================
export function createVan(ui) {
  const { ctx, root } = ui;
  const el = h(`<div class="layer van"><div class="crt">
    <div class="top"><span>AGIP · Unidad móvil 2 · ${CASE.lugar}</span><span class="clock"></span></div>
    <div class="grid">
      <div>
        <div class="box"><div class="t"><span>Cordura media</span><span class="blink">●</span></div><div class="san">--<small> %</small></div><div class="bar"><i></i></div></div>
        <div class="box" style="margin-top:1em"><div class="t"><span>Objetivos</span></div><ul class="obj"></ul></div>
      </div>
      <div>
        <div class="box"><div class="t"><span>Plano del pazo</span><span class="fl"></span></div><canvas class="map" width="640" height="330"></canvas></div>
        <div class="box" style="margin-top:1em"><div class="t"><span>Actividad paranormal</span><span class="pk"></span></div><canvas class="act" width="640" height="130"></canvas></div>
      </div>
    </div>
    <div class="foot"><span>Termina la investigación con el interruptor de la furgoneta</span><span class="dif"></span></div>
  </div></div>`);
  root.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const map = $('canvas.map'), mg = map.getContext('2d'), act = $('canvas.act'), ag = act.getContext('2d');
  const BUCKETS = 60, BUCKET_S = 2;
  const hist = new Float32Array(BUCKETS); let cur = 0, bucketT = 0, lastPeak = -1;
  let forced = false, visible = false, drawT = 0, blinkT = 0;

  const bump = (v) => { cur += v; lastPeak = ctx.time.elapsed; };
  ctx.bus.on('ghost:interact', () => bump(1));
  ctx.bus.on('ghost:emf', (d) => bump((d?.level ?? 2) / 2.5));
  ctx.bus.on('lights:flicker', () => bump(0.8));
  ctx.bus.on('ghost:voice', () => bump(1.5));
  ctx.bus.on('ghost:visible', (d) => { if (d?.on) bump(2.5); });
  ctx.bus.on('ghost:hunt:start', () => bump(4));
  ctx.bus.on('round:start', () => { hist.fill(0); cur = 0; lastPeak = -1; });

  function clockText() {
    const st = ctx.round?.startTime ?? 0; const mins = Math.floor((ctx.time.elapsed - st) / 60) + 47 + 23 * 60;
    return `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }

  function drawMap() {
    const W = map.width, H = map.height;
    mg.clearRect(0, 0, W, H);
    const rooms = ctx.world?.rooms ?? [];
    if (!rooms.length) return;
    // agrupar por planta
    const floors = new Map();
    for (const r of rooms) { const y = Math.round(((r.floorY ?? r.box.min.y) || 0) * 2) / 2; if (!floors.has(y)) floors.set(y, []); floors.get(y).push(r); }
    const keys = [...floors.keys()].sort((a, b) => a - b);
    const py = ctx.player.position.y;
    let pf = keys[0]; for (const k of keys) if (py >= k - 0.6) pf = k;
    const names = keys.length === 1 ? ['Planta única'] : keys.map((k, i) => (k < -0.5 ? 'Bodega' : i === keys.findIndex((x) => x >= -0.5) ? 'Planta baja' : 'Primera planta'));
    $('.fl').textContent = names[keys.indexOf(pf)] ?? '';
    const n = keys.length, gap = 14, cw = (W - gap * (n - 1)) / n;
    keys.forEach((k, fi) => {
      const list = floors.get(k);
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const r of list) { x0 = Math.min(x0, r.box.min.x); z0 = Math.min(z0, r.box.min.z); x1 = Math.max(x1, r.box.max.x); z1 = Math.max(z1, r.box.max.z); }
      const ox = fi * (cw + gap) + 8, oy = 24, aw = cw - 16, ah = H - 34;
      const s = Math.min(aw / (x1 - x0 || 1), ah / (z1 - z0 || 1));
      const offx = ox + (aw - (x1 - x0) * s) / 2, offz = oy + (ah - (z1 - z0) * s) / 2;
      const on = k === pf;
      mg.font = '15px Consolas, "Courier New", monospace'; mg.fillStyle = on ? '#ffb347' : 'rgba(255,179,71,.45)';
      mg.fillText(names[fi].toUpperCase(), ox, 15);
      for (const r of list) {
        const rx = offx + (r.box.min.x - x0) * s, rz = offz + (r.box.min.z - z0) * s, rw = (r.box.max.x - r.box.min.x) * s, rh = (r.box.max.z - r.box.min.z) * s;
        const lit = r.lights?.some?.((l) => l.visible && l.intensity > 0.01);
        mg.fillStyle = lit ? 'rgba(255,179,71,.16)' : 'rgba(255,179,71,.04)';
        mg.fillRect(rx, rz, rw, rh);
        mg.strokeStyle = on ? 'rgba(255,179,71,.85)' : 'rgba(255,179,71,.35)'; mg.lineWidth = 1.5;
        mg.strokeRect(rx + 0.5, rz + 0.5, rw - 1, rh - 1);
        const fs = Math.max(9, Math.min(14, rw / Math.max(4, r.name.length) * 1.5));
        if (rw > 28 && rh > 14) {
          mg.font = `${fs}px Consolas, "Courier New", monospace`; mg.fillStyle = on ? 'rgba(255,200,120,.9)' : 'rgba(255,179,71,.45)';
          mg.textAlign = 'center'; mg.textBaseline = 'middle';
          const words = r.name.split(' '); const lines = mg.measureText(r.name).width > rw - 6 && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [r.name];
          lines.forEach((ln, li) => mg.fillText(ln, rx + rw / 2, rz + rh / 2 + (li - (lines.length - 1) / 2) * fs * 1.1, rw - 4));
          mg.textAlign = 'left'; mg.textBaseline = 'alphabetic';
        }
      }
      if (on && blinkT % 1 < 0.6) {
        const p = ctx.player.position; const px = offx + (p.x - x0) * s, pz = offz + (p.z - z0) * s;
        if (px > ox - 4 && px < ox + aw + 4 && pz > oy - 4 && pz < oy + ah + 4) {
          mg.fillStyle = '#ffe2b0'; mg.beginPath(); mg.arc(px, pz, 4.5, 0, Math.PI * 2); mg.fill();
          mg.strokeStyle = 'rgba(255,226,176,.5)'; mg.beginPath(); mg.arc(px, pz, 9, 0, Math.PI * 2); mg.stroke();
        }
      }
    });
  }
  function drawAct() {
    const W = act.width, H = act.height;
    ag.clearRect(0, 0, W, H);
    ag.strokeStyle = 'rgba(255,179,71,.12)'; ag.lineWidth = 1;
    for (let i = 1; i < 4; i++) { ag.beginPath(); ag.moveTo(0, (H * i) / 4); ag.lineTo(W, (H * i) / 4); ag.stroke(); }
    for (let i = 1; i < 12; i++) { ag.beginPath(); ag.moveTo((W * i) / 12, 0); ag.lineTo((W * i) / 12, H); ag.stroke(); }
    ag.beginPath();
    for (let i = 0; i < BUCKETS; i++) {
      const raw = i === BUCKETS - 1 ? cur : hist[i + 1];
      const val = Math.min(1, raw / 6);
      const x = (i / (BUCKETS - 1)) * W, y = H - 6 - val * (H - 14);
      i ? ag.lineTo(x, y) : ag.moveTo(x, y);
    }
    ag.strokeStyle = '#ffb347'; ag.lineWidth = 2; ag.shadowColor = 'rgba(255,170,60,.8)'; ag.shadowBlur = 6; ag.stroke(); ag.shadowBlur = 0;
    ag.lineTo(W, H); ag.lineTo(0, H); ag.closePath(); ag.fillStyle = 'rgba(255,179,71,.08)'; ag.fill();
  }

  function refresh() {
    const san = ctx.player?.sanity ?? 100;
    $('.san').innerHTML = `${Math.round(san)}<small> %</small>`;
    $('.bar i').style.width = `${san}%`;
    $('.clock').textContent = clockText();
    const objs = ctx.round?.objectives?.length ? ctx.round.objectives : DEFAULT_OBJECTIVES;
    const found = ctx.round?.journalEvidence?.size ?? 0;
    $('.obj').innerHTML = objs.map((o, i) => {
      const text = typeof o === 'string' ? o : (o.text ?? o.name ?? '');
      let done = typeof o === 'object' && !!o.done;
      let label = text;
      if (o === DEFAULT_OBJECTIVES[0]) done = !!ctx.round?.guessedType;
      if (o === DEFAULT_OBJECTIVES[1]) { label = `${text} (${Math.min(3, found)}/3)`; done = found >= 3; }
      if (o === DEFAULT_OBJECTIVES[2]) done = hist.some((v) => v > 0) || cur > 0;
      return `<li class="${done ? 'done' : ''}">${label}</li>`;
    }).join('');
    const ago = lastPeak < 0 ? 'Sin registros' : `Último pico hace ${Math.round(ctx.time.elapsed - lastPeak)} s`;
    $('.pk').textContent = ago;
    const d = { aficionado: 'Aficionado', intermedio: 'Intermedio', profesional: 'Profesional' }[ctx.settings.difficulty] ?? '';
    $('.dif').textContent = `Dificultad: ${d}`;
  }

  function update(dt) {
    bucketT += dt; blinkT += dt;
    if (bucketT >= BUCKET_S) { bucketT = 0; hist.copyWithin(0, 1); hist[BUCKETS - 1] = cur; cur = 0; }
    let near = false;
    if (ctx.state === 'playing' && ctx.world?.vanPos) near = ctx.player.position.distanceTo(ctx.world.vanPos) < 3;
    const want = (near || forced) && !ui.blocking();
    if (want !== visible) { visible = want; el.classList.toggle('on', visible); if (visible) { refresh(); drawMap(); drawAct(); } }
    if (!visible) return;
    drawT -= dt;
    if (drawT <= 0) { drawT = 0.25; refresh(); drawMap(); drawAct(); }
  }
  return { el, update, bump, set forced(v) { forced = v; }, get visible() { return visible; }, hist };
}

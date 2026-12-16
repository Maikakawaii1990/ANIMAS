// Menú principal, pantallas de carga, expediente del encargo, ajustes y créditos.
import { TIPS, DIFFICULTIES, CASE, euros } from './data.js';

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// ---------------- Carga ----------------
export function createLoading(root) {
  const el = h(`<div class="layer loading on">
    <div class="ld-flame"></div>
    <div class="ld-title">ÁNIMAS</div>
    <div class="ld-sub caps">Preparando el expediente</div>
    <div class="ld-bar"></div>
    <div class="ld-tip"><b class="caps">Consejo de la Asociación</b><span></span></div>
  </div>`);
  root.appendChild(el);
  const tip = el.querySelector('.ld-tip'), tipText = tip.querySelector('span'), sub = el.querySelector('.ld-sub');
  let i = (Math.random() * TIPS.length) | 0, timer = null;
  const next = () => {
    tip.style.opacity = 0;
    setTimeout(() => { i = (i + 1) % TIPS.length; tipText.textContent = TIPS[i]; tip.style.opacity = 1; }, 800);
  };
  tipText.textContent = TIPS[i];
  const api = {
    el,
    show(text = 'Preparando el expediente') { sub.textContent = text; el.classList.add('on', 'catch'); clearInterval(timer); timer = setInterval(next, 6500); next(); },
    hide() { el.classList.remove('on', 'catch'); clearInterval(timer); },
  };
  timer = setInterval(next, 6500);
  return api;
}

// ---------------- Lluvia del menú (canvas 2D, primer plano sutil) ----------------
function rainCanvas(canvas) {
  const g = canvas.getContext('2d');
  const drops = [];
  let w = 0, hh = 0, running = false, last = 0;
  function resize() { w = canvas.width = Math.ceil(innerWidth / 1.5); hh = canvas.height = Math.ceil(innerHeight / 1.5); }
  for (let i = 0; i < 170; i++) drops.push({ x: Math.random(), y: Math.random(), z: Math.random(), l: 0 });
  function frame(t) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (t - last < 30) return; const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (canvas.width !== Math.ceil(innerWidth / 1.5)) resize();
    g.clearRect(0, 0, w, hh);
    g.lineCap = 'round';
    for (const d of drops) {
      const sp = 0.9 + d.z * 1.6;
      d.y += dt * sp; d.x += dt * sp * 0.12;
      if (d.y > 1.05) { d.y = -0.1; d.x = Math.random() * 1.1 - 0.1; d.z = Math.random(); }
      const len = (14 + d.z * 38);
      g.strokeStyle = `rgba(200,210,225,${0.05 + d.z * 0.16})`;
      g.lineWidth = 0.5 + d.z * 0.9;
      g.beginPath(); g.moveTo(d.x * w, d.y * hh); g.lineTo(d.x * w - len * 0.12, d.y * hh - len); g.stroke();
    }
  }
  return { start() { if (running) return; running = true; resize(); requestAnimationFrame(frame); }, stop() { running = false; } };
}

// ---------------- Menú ----------------
export function createMenu(ui) {
  const { ctx, root } = ui;
  const el = h(`<div class="layer menu catch">
    <canvas class="rain"></canvas>
    <div class="stamp-date caps">Ourense · Galicia<br>${CASE.fecha}</div>
    <div class="col">
      <div class="org caps">Asociación Galega de Investigación Psicofónica</div>
      <h1>ÁNIMAS</h1>
      <p class="tagline">Los muertos de esta tierra no se van. Se quedan, y esperan a que alguien pregunte.</p>
      <nav>
        <button class="primary" data-a="investigar"><span class="n">I</span>Investigar<span class="d">Acudir al pazo esta misma noche</span></button>
        <button data-a="contrato"><span class="n">II</span>Contrato<span class="d">Leer el expediente y elegir la dificultad</span></button>
        <button data-a="ajustes"><span class="n">III</span>Ajustes<span class="d">Imagen, sonido y control</span></button>
        <button data-a="creditos"><span class="n">IV</span>Créditos<span class="d">Quién firma este disparate</span></button>
      </nav>
    </div>
    <div class="foot">
      <div class="fund caps">Fondos de la asociación<b class="fondos"></b></div>
      <div class="case caps">Encargo en curso · <span class="dif"></span><b>${CASE.lugar}</b><i>${CASE.direccion}</i></div>
    </div>
  </div>`);
  root.appendChild(el);
  const rain = rainCanvas(el.querySelector('canvas.rain'));

  // ----- Expediente -----
  const dossier = h(`<div class="sheet"><div class="dossier">
    <div class="clip"></div>
    <div class="hdr">
      <div class="org">Asociación Galega de<br>Investigación Psicofónica</div>
      <div class="exp">Expediente<br><b>${CASE.expediente}</b></div>
    </div>
    <div class="stamp">URGENTE</div>
    <h2>${CASE.lugar}</h2>
    <div class="addr">${CASE.direccion}</div>
    <dl>
      <dt>Solicitante</dt><dd>${CASE.cliente}</dd>
      <dt>Fecha</dt><dd>${CASE.fecha}, a las ${CASE.hora}</dd>
      <dt>Honorarios</dt><dd>${euros(CASE.honorarios)} + primas por resultados</dd>
    </dl>
    ${CASE.descripcion.map((p) => `<p>${p}</p>`).join('')}
    <div class="diffs">${DIFFICULTIES.map((d) => `<button data-d="${d.id}"><b>${d.name}</b><span>× ${d.mult} recompensa</span><span>${d.setup}</span><span>${d.sanity}</span><span>${d.hunts}</span></button>`).join('')}</div>
    <div class="note"></div>
    <div class="actions"><button class="btn ghost" data-a="volver">Volver</button><button class="btn" data-a="aceptar">Aceptar el encargo</button></div>
  </div></div>`);
  el.appendChild(dossier);
  const note = dossier.querySelector('.note');
  function syncDiff() {
    for (const b of dossier.querySelectorAll('[data-d]')) b.classList.toggle('sel', b.dataset.d === ctx.settings.difficulty);
    const d = DIFFICULTIES.find((x) => x.id === ctx.settings.difficulty) ?? DIFFICULTIES[1];
    note.textContent = `— ${d.note}`;
    el.querySelector('.dif').textContent = d.name;
  }
  dossier.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { ctx.settings.difficulty = b.dataset.d; ctx.saveSettings(); syncDiff(); ctx.audio?.play('interruptor', { volume: 0.4 }); }
    if (b.dataset.a === 'volver') open(null);
    if (b.dataset.a === 'aceptar') ui.beginInvestigation();
  });

  // ----- Créditos -----
  const credits = h(`<div class="sheet"><div class="panel credits">
    <h3>Créditos <small>AGIP · 1987</small></h3>
    <p><span class="c-role">Dirección del expediente</span>La Junta Directiva de la Asociación Galega de Investigación Psicofónica, reunida en sesión extraordinaria en un bar de Ourense.</p>
    <p><span class="c-role">Motor</span>Three.js y WebAudio. Ni una sola textura ni un solo sonido grabado: todo se genera en tiempo real en tu equipo.</p>
    <p><span class="c-role">Asesoramiento folclórico</span>Las abuelas de toda Galicia, que ya avisaron y nadie hizo caso.</p>
    <p><span class="c-role">Seguro de vida</span>En trámite.</p>
    <div class="actions"><button class="btn ghost" data-a="volver">Volver</button></div>
  </div></div>`);
  el.appendChild(credits);
  credits.addEventListener('click', (e) => { if (e.target.closest('[data-a=volver]')) open(null); });

  const settingsHost = h(`<div class="sheet"></div>`);
  el.appendChild(settingsHost);

  let current = null;
  function open(which) {
    current = which;
    dossier.classList.toggle('on', which === 'contrato');
    credits.classList.toggle('on', which === 'creditos');
    settingsHost.classList.toggle('on', which === 'ajustes');
    if (which === 'ajustes') settingsHost.appendChild(ui.settings.el), ui.settings.sync();
    el.querySelector('.col').style.opacity = which ? 0.35 : 1;
  }
  el.querySelector('nav').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    ctx.audio?.play('interruptor', { volume: 0.35 });
    const a = b.dataset.a;
    if (a === 'investigar') ui.beginInvestigation();
    else open(current === a ? null : a);
  });
  el.querySelector('nav').addEventListener('mouseover', (e) => {
    const b = e.target.closest('button'); if (!b || b === lastHover) return; lastHover = b;
    ctx.audio?.play('cem_pitido', { volume: 0.04, rate: 0.5, level: 0 });
  });
  let lastHover = null;
  el.querySelector('.col').style.transition = 'opacity .5s';

  // ----- Cámara cinematográfica: lenta órbita alrededor del pazo -----
  let center = null, radius = 20, baseAngle = 0, camH = 2.6, t0 = 0;
  function computeOrbit() {
    const T = ctx.THREE, w = ctx.world;
    if (!w) return;
    const b = new T.Box3();
    if (w.rooms?.length) for (const r of w.rooms) b.union(r.box); else b.setFromObject(w.root);
    center = b.getCenter(new T.Vector3());
    const size = b.getSize(new T.Vector3());
    const sp = w.playerSpawn ?? new T.Vector3(0, 0, 10);
    const dx = sp.x - center.x, dz = sp.z - center.z;
    baseAngle = Math.atan2(dx, dz);
    radius = Math.max(Math.hypot(dx, dz) * 1.05, Math.max(size.x, size.z) * 0.85 + 6);
    camH = (b.min.y || 0) + Math.min(4.5, size.y * 0.35 + 1);
    center.y = b.min.y + size.y * 0.42;
  }

  function update(dt) {
    if (ctx.state !== 'menu' || !ctx.world) return;
    if (!center) computeOrbit();
    t0 += dt;
    const p = ctx.player;
    const a = baseAngle + Math.sin(t0 * 0.035) * 0.42 + 0.18;
    const r = radius * (1 + Math.sin(t0 * 0.05 + 1) * 0.05);
    const x = center.x + Math.sin(a) * r, z = center.z + Math.cos(a) * r;
    const y = camH - p.eyeHeight + Math.sin(t0 * 0.11) * 0.15;
    p.body.position.set(x, y, z);
    const dx = center.x - x, dz = center.z - z;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = Math.atan2(center.y - (y + p.eyeHeight), Math.hypot(dx, dz)) + 0.04;
    p.body.rotation.y = p.yaw; p.head.rotation.x = p.pitch;
  }

  function setFondos(v) { el.querySelector('.fondos').textContent = euros(v); }

  return {
    el, open, update, setFondos,
    show() { el.classList.add('on'); rain.start(); syncDiff(); setFondos(ui.fondos()); open(null); computeOrbit(); },
    hide() { el.classList.remove('on'); rain.stop(); open(null); },
  };
}

// ---------------- Ajustes (compartido entre menú y pausa) ----------------
export function createSettings(ui) {
  const { ctx } = ui;
  const el = h(`<div class="panel">
    <h3>Ajustes <small>Se guardan en este equipo</small></h3>
    <div class="row"><label>Calidad gráfica<small>Sombras, postproceso, resolución</small></label>
      <div class="seg" data-k="quality"><button data-v="baja">Baja</button><button data-v="media">Media</button><button data-v="alta">Alta</button></div></div>
    <div class="row"><label>Sensibilidad<small>Ratón</small></label>
      <div class="rng"><input type="range" data-k="sensitivity" min="0.2" max="3" step="0.05"><output></output></div></div>
    <div class="row"><label>Volumen<small>General</small></label>
      <div class="rng"><input type="range" data-k="volume" min="0" max="1" step="0.01"><output></output></div></div>
    <div class="row"><label>Subtítulos<small>Psicofonías y voces</small></label>
      <div class="seg" data-k="subtitles"><button data-v="no">No</button><button data-v="si">Sí</button></div></div>
    <div class="row"><label>Tamaño de la interfaz<small>Accesibilidad</small></label>
      <div class="seg" data-k="uiScale"><button data-v="0.85">Pequeño</button><button data-v="1">Normal</button><button data-v="1.2">Grande</button></div></div>
    <div class="actions"><button class="btn ghost" data-a="volver">Volver</button></div>
  </div>`);
  let onBack = null;
  function fmt(k, v) { return k === 'volume' ? `${Math.round(v * 100)} %` : `${(+v).toFixed(2)}`; }
  function sync() {
    const s = ctx.settings;
    for (const seg of el.querySelectorAll('.seg')) {
      const k = seg.dataset.k;
      let v = s[k];
      if (k === 'subtitles') v = s.subtitles === false ? 'no' : 'si';
      if (k === 'uiScale') v = String(s.uiScale ?? 1);
      for (const b of seg.children) b.classList.toggle('sel', b.dataset.v === v);
    }
    for (const r of el.querySelectorAll('input[type=range]')) {
      r.value = s[r.dataset.k] ?? 1;
      r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
      r.nextElementSibling.textContent = fmt(r.dataset.k, r.value);
    }
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'volver') { onBack?.(); return; }
    const seg = b.closest('.seg'); if (!seg) return;
    const k = seg.dataset.k, v = b.dataset.v;
    if (k === 'quality') { ctx.settings.quality = v; ctx.post?.setQuality?.(v); }
    if (k === 'subtitles') ctx.settings.subtitles = v === 'si';
    if (k === 'uiScale') { ctx.settings.uiScale = +v; ui.rescale(); }
    ctx.saveSettings(); sync();
    ctx.audio?.play('interruptor', { volume: 0.35 });
  });
  el.addEventListener('input', (e) => {
    const r = e.target; if (r.type !== 'range') return;
    ctx.settings[r.dataset.k] = +r.value;
    r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
    r.nextElementSibling.textContent = fmt(r.dataset.k, r.value);
  });
  el.addEventListener('change', () => ctx.saveSettings());
  return { el, sync, set onBack(fn) { onBack = fn; } };
}

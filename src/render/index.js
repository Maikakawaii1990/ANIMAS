import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { createSky } from './sky.js';
import { createRain, createSplashes, createHeightmap } from './rain.js';
import { createDust } from './dust.js';
import { isGlass, patchRainGlass } from './glass.js';
import { FS_VERT, LUM_FRAG, ADAPT_FRAG, COMPOSITE_FRAG, GRADE_FRAG, LENS_FRAG } from './shaders.js';

// =============================================================================================
// RENDER de ÁNIMAS
//  Escena (HDR, half-float, depth texture) → GTAO → composición volumétrica (linterna + halos)
//  → Bloom → tonemapping ACES + adaptación ocular + gradación → SMAA/FXAA → lente (grano, CA,
//  viñeta, distorsión, gotas, interferencia) → pantalla.
// =============================================================================================

export const QUALITY = {
  alta:  { pr: 1.5, ao: true,  aoHalf: false, aoSamples: 12, bloom: true, aa: 'smaa', steps: 14, rain: 12000, splash: 1400, dust: 2600, moonShadow: 2048, lensRain: true },
  media: { pr: 1.0, ao: true,  aoHalf: true,  aoSamples: 8,  bloom: true, aa: 'fxaa', steps: 8,  rain: 7000,  splash: 800,  dust: 1500, moonShadow: 1024, lensRain: true },
  baja:  { pr: 0.75, ao: false, aoHalf: true, aoSamples: 6,  bloom: false, aa: 'fxaa', steps: 5, rain: 3000,  splash: 300,  dust: 600,  moonShadow: 0,    lensRain: false },
};

// Parámetros artísticos (ajustables en caliente desde la consola: __ctx.post.params)
export const PARAMS = {
  exposure: 1.0,          // exposición base
  key: 0.05,              // luminancia media objetivo de la adaptación ocular
  minE: 0.7, maxE: 2.4,   // límites de adaptación (oscuro ≠ visible: el terror necesita negro)
  adaptRate: 1.6,         // 1/s
  aoStrength: 0.9,
  volDensity: 0.012,      // densidad de dispersión del haz de linterna
  bulbHalo: 0.0035,       // densidad de dispersión para halos de bombillas
  bloomStrength: 0.32, bloomRadius: 0.55, bloomThreshold: 0.9,
  grain: 0.045, vignette: 0.42, ca: 0.0035, distortion: 0.045,
  saturation: 0.86, contrast: 1.06,
  shadowTint: [0.90, 1.02, 1.06], midTint: [1.05, 1.0, 0.93], highTint: [1.0, 0.99, 0.97],
  fogOut: 0.030, fogIn: 0.010,
  fogColorOut: [0.010, 0.013, 0.019], fogColorIn: [0.002, 0.002, 0.0025],
  envOut: 0.35, envIn: 0.06,
  moon: 0.32, moonColor: 0x8ea4c8,
};

function makeEnv(renderer) {
  // Entorno nocturno tenue para reflejos especulares sutiles (no para iluminar).
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; void main(){
      vec3 d = normalize(vD); float h = d.y;
      vec3 sky = mix(vec3(0.030, 0.036, 0.050), vec3(0.016, 0.020, 0.030), smoothstep(0.0, 0.8, h));
      vec3 moonDir = normalize(vec3(-0.35, 0.42, -0.84));
      sky += vec3(0.20, 0.23, 0.30) * pow(max(dot(d, moonDir), 0.0), 8.0) * 0.4;
      vec3 ground = vec3(0.006, 0.006, 0.007);
      vec3 c = mix(ground, sky, smoothstep(-0.08, 0.05, h));
      // Algunas \"ventanas\" cálidas muy tenues para dar vida a los reflejos interiores
      c += vec3(0.08, 0.05, 0.025) * smoothstep(0.985, 0.995, dot(d, normalize(vec3(0.8, 0.15, 0.3))));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose(); mat.dispose();
  return rt.texture;
}

class FSPass extends Pass {
  constructor(frag, uniforms, defines = {}) {
    super();
    this.material = new THREE.ShaderMaterial({ uniforms, defines, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.material);
    this.uniforms = uniforms;
  }
  render(renderer, writeBuffer, readBuffer) {
    if (this.uniforms.tDiffuse) this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

export function createRender(ctx) {
  const { renderer, scene, camera, bus } = ctx;
  const params = ctx.params || new URLSearchParams(location.search);
  const RTEST = params.get('rtest') === '1';
  const P = PARAMS;

  // ---------------------------------------------------------------- renderer
  // ACES Filmic (no AgX): su pie de curva hunde las sombras con suavidad y quema las altas a blanco
  // (bombillas, haz de linterna) — el contraste cinematográfico del terror; AgX queda lavado y plano
  // en escenas casi negras. El tonemapping lo aplicamos nosotros en GradePass sobre HDR.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r187: PCFSoft eliminado; PCF ya filtra suave (usa shadow.radius)
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 1);

  // ---------------------------------------------------------------- entorno
  const group = new THREE.Group(); group.name = 'render:fx';
  scene.add(group);
  const sky = createSky();
  group.add(sky.mesh);
  const env = makeEnv(renderer);
  scene.environment = env;
  scene.environmentIntensity = P.envOut;
  const fog = new THREE.FogExp2(new THREE.Color(...P.fogColorOut), P.fogOut);
  scene.fog = fog;

  // Luz de luna (direccional, sombras que siguen al jugador). También la usa el relámpago.
  const moon = new THREE.DirectionalLight(P.moonColor, P.moon);
  moon.name = 'render:luna';
  const moonDir = sky.uniforms.uMoonDir.value.clone();
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03; moon.shadow.radius = 3;
  const sc = moon.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 120;
  scene.add(moon, moon.target);

  // ---------------------------------------------------------------- partículas
  const lightU = {
    uSpotPos: { value: new THREE.Vector3() }, uSpotDir: { value: new THREE.Vector3(0, 0, -1) },
    uSpotColor: { value: new THREE.Color(0, 0, 0) }, uSpotCos: { value: 0.9 }, uSpotCosIn: { value: 0.95 },
    uSpotRange: { value: 15 }, uFlash: { value: 0 },
  };
  const hm = createHeightmap(512);
  const rain = createRain(lightU, hm.uniforms, QUALITY.alta.rain);
  const splashes = createSplashes(lightU, hm.uniforms, QUALITY.alta.splash);
  const dust = createDust(lightU, QUALITY.alta.dust);
  group.add(rain.mesh, splashes.mesh, dust.points);
  const glassShared = { uTime: { value: 0 }, uWet: { value: 1 } };

  // ---------------------------------------------------------------- objetivos de render
  const size = new THREE.Vector2();
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1), samples: 0 });
  sceneRT.texture.name = 'animas.escena';
  const lumRT = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const adaptRT = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  let adaptIdx = 0, adaptReset = 1;
  const lumQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tScene: { value: sceneRT.texture } }, vertexShader: FS_VERT, fragmentShader: LUM_FRAG, depthTest: false, depthWrite: false }));
  const adaptU = { tLum: { value: lumRT.texture }, tPrev: { value: null }, uRate: { value: 0.05 }, uReset: { value: 1 } };
  const adaptQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: adaptU, vertexShader: FS_VERT, fragmentShader: ADAPT_FRAG, depthTest: false, depthWrite: false }));

  class ScenePass extends Pass {
    constructor() { super(); this.needsSwap = false; }
    setSize(w, h) { sceneRT.setSize(w, h); }
    render(r) {
      r.setRenderTarget(sceneRT);
      r.clear();
      r.render(scene, camera);
      // adaptación ocular
      r.setRenderTarget(lumRT); lumQuad.render(r);
      const prev = adaptRT[adaptIdx], next = adaptRT[1 - adaptIdx];
      adaptU.tPrev.value = prev.texture; adaptU.uReset.value = adaptReset; adaptReset = 0;
      r.setRenderTarget(next); adaptQuad.render(r);
      adaptIdx = 1 - adaptIdx;
      gradeU.tAdapt.value = next.texture;
    }
  }

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  const scenePass = new ScenePass();
  const gtao = new GTAOPass(scene, camera, 1, 1, { depthTexture: sceneRT.depthTexture },
    { radius: 0.45, distanceExponent: 1.6, thickness: 1.2, distanceFallOff: 1.0, scale: 1.0, samples: 12, screenSpaceRadius: false },
    { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  gtao.output = GTAOPass.OUTPUT.Off;
  gtao.needsSwap = false;
  let aoHalf = false;
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => gtaoSetSize(aoHalf ? Math.ceil(w / 2) : w, aoHalf ? Math.ceil(h / 2) : h);

  const compU = {
    tScene: { value: sceneRT.texture }, tDepth: { value: sceneRT.depthTexture }, tAO: { value: gtao.gtaoMap },
    uAO: { value: P.aoStrength }, uNear: { value: camera.near }, uFar: { value: camera.far },
    uTime: { value: 0 }, uFrame: { value: 0 }, uDensity: { value: P.volDensity }, uSpotOn: { value: 0 }, uIndoor: { value: 1 }, uFogBoost: { value: 0 },
    uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
    uSpotPos: lightU.uSpotPos, uSpotDir: lightU.uSpotDir, uSpotColor: lightU.uSpotColor, uSpotCos: lightU.uSpotCos, uSpotCosIn: lightU.uSpotCosIn, uSpotRange: lightU.uSpotRange,
    uPLPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uPLCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uPLDensity: { value: P.bulbHalo },
    uFlashCol: { value: new THREE.Vector3() },
  };
  const compPass = new FSPass(COMPOSITE_FRAG, compU, { STEPS: 14, USE_AO: 1 });

  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), P.bloomStrength, P.bloomRadius, P.bloomThreshold);

  const gradeU = {
    tDiffuse: { value: null }, tAdapt: { value: adaptRT[0].texture },
    uExposure: { value: P.exposure }, uKey: { value: P.key }, uMinE: { value: P.minE }, uMaxE: { value: P.maxE }, uAdaptOn: { value: 1 },
    uSanity: { value: 0 }, uHunt: { value: 0 }, uFlicker: { value: 0 }, uTime: { value: 0 }, uSat: { value: P.saturation }, uContrast: { value: P.contrast },
    uShadowTint: { value: new THREE.Vector3(...P.shadowTint) }, uMidTint: { value: new THREE.Vector3(...P.midTint) }, uHighTint: { value: new THREE.Vector3(...P.highTint) },
  };
  const gradePass = new FSPass(GRADE_FRAG, gradeU);
  const smaa = new SMAAPass();
  const fxaa = new FXAAPass();
  const lensU = {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
    uDistort: { value: P.distortion }, uCA: { value: P.ca }, uVig: { value: P.vignette }, uGrain: { value: P.grain },
    uSanity: { value: 0 }, uHunt: { value: 0 }, uFlicker: { value: 0 }, uRainLens: { value: 0 }, uRainTime: { value: 0 }, uFlash: { value: 0 },
  };
  const lensPass = new FSPass(LENS_FRAG, lensU);
  lensPass.setSize = (w, h) => lensU.uRes.value.set(w, h);

  for (const p of [scenePass, gtao, compPass, bloom, gradePass, smaa, fxaa, lensPass]) composer.addPass(p);
  lensPass.renderToScreen = true;

  // ---------------------------------------------------------------- estado
  const state = {
    quality: null, q: null,
    sanityManual: 0, sanity: 0, hunt: 0, huntTarget: 0, flicker: 0,
    indoor: 1, rainLens: 0, flash: 0, flashT: 0, nextFlash: 6 + Math.random() * 10, strobes: [],
    hmTimer: 0, hmDone: 0, scanTimer: 0, lightsTimer: 0, nearLights: [],
    flashlightOn: true,
  };
  const tmpV = new THREE.Vector3(), camPos = new THREE.Vector3(), FLASH_COL = new THREE.Color(0xdde6ff);
  let testScene = null;

  function setQuality(q) {
    const Q = QUALITY[q] || QUALITY.alta;
    state.quality = q in QUALITY ? q : 'alta'; state.q = Q;
    const pr = Math.min(devicePixelRatio || 1, Q.pr);
    renderer.setPixelRatio(pr);
    composer.setPixelRatio(pr);
    gtao.enabled = Q.ao;
    aoHalf = Q.aoHalf;
    gtao.updateGtaoMaterial({ samples: Q.aoSamples });
    const steps = Q.steps;
    if (compPass.material.defines.STEPS !== steps || !!compPass.material.defines.USE_AO !== Q.ao) {
      compPass.material.defines.STEPS = steps;
      if (Q.ao) compPass.material.defines.USE_AO = 1; else delete compPass.material.defines.USE_AO;
      compPass.material.needsUpdate = true;
    }
    bloom.enabled = Q.bloom;
    smaa.enabled = Q.aa === 'smaa'; fxaa.enabled = Q.aa === 'fxaa';
    rain.setCount(Q.rain); splashes.setCount(Q.splash);
    dust.uniforms.uAmount.value = Q.dust / QUALITY.alta.dust;
    moon.castShadow = Q.moonShadow > 0;
    if (Q.moonShadow && moon.shadow.mapSize.x !== Q.moonShadow) {
      moon.shadow.mapSize.set(Q.moonShadow, Q.moonShadow);
      moon.shadow.map?.dispose(); moon.shadow.map = null;
    }
    resize(innerWidth, innerHeight);
  }

  function resize(w, h) {
    renderer.getSize(size);
    w = w || size.x; h = h || size.y;
    composer.setSize(w, h);
    const pr = renderer.getPixelRatio();
    bloom.resolution.set(w * pr, h * pr);
    dust.uniforms.uScale.value = h * pr * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    rain.uniforms.uPix.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (h * pr);
  }

  // ---------------------------------------------------------------- luces cercanas (halos)
  function roomAt(p) {
    if (testScene) return testScene.roomAt(p);
    return ctx.world?.roomAt?.(p) ?? null;
  }
  function gatherLights() {
    const list = [];
    const room = roomAt(camPos);
    const cand = new Set();
    if (room?.lights) for (const l of room.lights) cand.add(l);
    scene.traverseVisible((o) => { if (o.isLight && o.userData.volumetric) cand.add(o); });
    if (testScene) for (const l of testScene.lights) cand.add(l);
    for (const l of cand) {
      if (!(l.isPointLight || l.isSpotLight) || l.userData.volumetric === false) continue;
      if (l === ctx.equipment?.flashlight) continue;
      l.getWorldPosition(tmpV);
      const d = tmpV.distanceTo(camPos);
      if (d > 18) continue;
      list.push({ l, s: (l.intensity || 0) / (d * d + 1) });
    }
    list.sort((a, b) => b.s - a.s);
    state.nearLights = list.slice(0, 4).map((e) => e.l);
  }
  function lightVisible(l) { for (let o = l; o; o = o.parent) if (!o.visible) return false; return true; }

  // ---------------------------------------------------------------- relámpagos
  function lightning(intensity = 0.6 + Math.random() * 0.6) {
    state.flashT = 0;
    const n = 1 + Math.floor(Math.random() * 3);
    state.strobes = [];
    let t = 0;
    for (let i = 0; i < n; i++) { state.strobes.push([t, intensity * (i === 0 ? 1 : 0.4 + Math.random() * 0.7)]); t += 0.06 + Math.random() * 0.16; }
    const a = Math.random() * Math.PI * 2;
    sky.uniforms.uFlashDir.value.set(Math.cos(a), 0.25 + Math.random() * 0.4, Math.sin(a)).normalize();
    const delay = 0.8 + Math.random() * 3.5;
    bus.emit('weather:lightning', { intensity, delay });
    if (!ctx.audio?.handlesLightning) setTimeout(() => ctx.audio?.play?.('trueno', { volume: Math.min(1, intensity * (1.4 - delay * 0.15)) }), delay * 1000);
  }

  // ---------------------------------------------------------------- bus
  bus.on('ghost:hunt:start', () => { state.huntTarget = 1; });
  bus.on('ghost:hunt:end', () => { state.huntTarget = 0; });
  bus.on('round:start', () => { state.huntTarget = 0; state.hunt = 0; adaptReset = 1; });
  bus.on('player:died', () => { state.flicker = 1; });

  // ---------------------------------------------------------------- API
  const post = {
    composer, params: P, moon, sky, quality: QUALITY, env,
    get qualityLevel() { return state.quality; },
    render() {
      composer.render(ctx.time?.dt ?? 1 / 60);
    },
    resize,
    setFlashlight(on) { state.flashlightOn = !!on; },
    flicker(amount = 0.6) { state.flicker = Math.max(state.flicker, THREE.MathUtils.clamp(amount, 0, 1)); },
    setSanityFx(v) { state.sanityManual = THREE.MathUtils.clamp(v, 0, 1); },
    setQuality(q) { if (ctx.settings) ctx.settings.quality = q; setQuality(q); },
    lightning,
    refreshHeightmap() { state.hmDone = 0; state.hmTimer = 0; },
    resetAdaptation() { adaptReset = 1; },
    update(dt) {
      const t = (ctx.time?.elapsed ?? 0);
      if (ctx.settings?.quality && ctx.settings.quality !== state.quality) setQuality(ctx.settings.quality);
      camera.updateMatrixWorld();
      camera.getWorldPosition(camPos);

      // Interior / exterior
      const inRoom = roomAt(camPos) != null;
      const k = 1 - Math.exp(-dt * 2.2);
      state.indoor += ((inRoom ? 1 : 0) - state.indoor) * k;
      const I = state.indoor;
      fog.density = THREE.MathUtils.lerp(P.fogOut, P.fogIn, I);
      fog.color.setRGB(
        THREE.MathUtils.lerp(P.fogColorOut[0], P.fogColorIn[0], I) * (1 + state.flash * 6 * (1 - I)),
        THREE.MathUtils.lerp(P.fogColorOut[1], P.fogColorIn[1], I) * (1 + state.flash * 6 * (1 - I)),
        THREE.MathUtils.lerp(P.fogColorOut[2], P.fogColorIn[2], I) * (1 + state.flash * 7 * (1 - I)));
      if (scene.fog !== fog) scene.fog = fog;
      scene.environmentIntensity = THREE.MathUtils.lerp(P.envOut, P.envIn, I);
      const rainTarget = (!inRoom && state.q.lensRain) ? 1 : 0;
      state.rainLens += (rainTarget - state.rainLens) * (1 - Math.exp(-dt * (rainTarget ? 0.5 : 0.35)));

      // Relámpagos
      state.nextFlash -= dt;
      if (state.nextFlash <= 0) { lightning(); state.nextFlash = 14 + Math.random() * 30; }
      state.flashT += dt;
      let f = 0;
      for (const [st, a] of state.strobes) { const x = state.flashT - st; if (x >= 0) f = Math.max(f, a * Math.exp(-x * 14) * (x < 0.03 ? x / 0.03 : 1)); }
      state.flash = f;
      sky.uniforms.uFlash.value = f;
      lightU.uFlash.value = f;
      lensU.uFlash.value = f;
      moon.intensity = P.moon + f * 9;
      moon.color.setHex(P.moonColor).lerp(FLASH_COL, Math.min(1, f));

      // Luna sigue al jugador (texel-snapped para que la sombra no tiemble)
      const texel = (sc.right - sc.left) / (moon.shadow.mapSize.x || 1024);
      const tx = Math.round(camPos.x / texel) * texel, tz = Math.round(camPos.z / texel) * texel;
      moon.target.position.set(tx, 0, tz);
      moon.position.set(tx + moonDir.x * 60, moonDir.y * 60, tz + moonDir.z * 60);

      // Cielo y partículas siguen a la cámara
      sky.mesh.position.copy(camPos);
      sky.uniforms.uTime.value = t;
      rain.uniforms.uTime.value = t; rain.uniforms.uCam.value.copy(camPos);
      splashes.uniforms.uTime.value = t; splashes.uniforms.uCam.value.copy(camPos);
      dust.uniforms.uTime.value = t; dust.uniforms.uCam.value.copy(camPos); dust.uniforms.uIndoor.value = I;
      glassShared.uTime.value = t;

      // Linterna (SpotLight de EQUIPO, o la de prueba)
      const fl = testScene?.flashlight || ctx.equipment?.flashlight;
      const on = !!fl && state.flashlightOn && fl.intensity > 0 && lightVisible(fl);
      compU.uSpotOn.value = on ? 1 : 0;
      if (fl) {
        fl.getWorldPosition(lightU.uSpotPos.value);
        if (fl.target?.parent) { fl.target.getWorldPosition(tmpV); lightU.uSpotDir.value.copy(tmpV).sub(lightU.uSpotPos.value).normalize(); }
        else camera.getWorldDirection(lightU.uSpotDir.value);
        lightU.uSpotCos.value = Math.cos(fl.angle);
        lightU.uSpotCosIn.value = Math.cos(fl.angle * (1 - (fl.penumbra ?? 0)));
        lightU.uSpotRange.value = fl.distance > 0 ? fl.distance : 25;
        lightU.uSpotColor.value.copy(fl.color).multiplyScalar(on ? fl.intensity : 0);
      } else lightU.uSpotColor.value.setRGB(0, 0, 0);

      // Halos de luces cercanas
      state.lightsTimer -= dt;
      if (state.lightsTimer <= 0) { gatherLights(); state.lightsTimer = 0.4; }
      const fuseOn = ctx.world?.fuseBox?.on !== false || !!testScene;
      for (let i = 0; i < 4; i++) {
        const l = state.nearLights[i];
        const col = compU.uPLCol.value[i];
        if (l && fuseOn && lightVisible(l) && l.intensity > 0) {
          l.getWorldPosition(compU.uPLPos.value[i]);
          col.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * (l.userData.haloScale ?? 1));
        } else col.set(0, 0, 0);
      }

      // Cámara para la reconstrucción
      compU.uProjInv.value.copy(camera.projectionMatrixInverse);
      compU.uCamWorld.value.copy(camera.matrixWorld);
      compU.uCamPos.value.copy(camPos);
      compU.uNear.value = camera.near; compU.uFar.value = camera.far;
      compU.uTime.value = t; compU.uFrame.value = (compU.uFrame.value + 1) % 64;
      compU.uDensity.value = P.volDensity; compU.uPLDensity.value = P.bulbHalo; compU.uAO.value = P.aoStrength;

      // Cordura, cacería y parpadeo
      const san = ctx.player?.sanity ?? 100;
      const auto = THREE.MathUtils.smoothstep(1 - san / 100, 0.45, 1.0); // efectos por debajo del 55 %
      state.sanity += (Math.max(auto, state.sanityManual) - state.sanity) * (1 - Math.exp(-dt * 1.5));
      state.hunt += (state.huntTarget - state.hunt) * (1 - Math.exp(-dt * (state.huntTarget ? 4 : 1.2)));
      let hf = 0;
      if (state.hunt > 0.05) {
        // Parpadeo durante la cacería: caídas breves e irregulares
        const s = Math.sin(t * 23.0) * Math.sin(t * 7.3 + 1.0) * Math.sin(t * 2.1);
        hf = s > 0.55 ? 0.6 * state.hunt : 0;
      }
      state.flicker = Math.max(0, state.flicker - dt * 2.5);
      const flick = Math.max(state.flicker, hf);
      gradeU.uSanity.value = lensU.uSanity.value = state.sanity;
      gradeU.uHunt.value = lensU.uHunt.value = state.hunt;
      lensU.uFlicker.value = flick;
      gradeU.uTime.value = lensU.uTime.value = t;
      lensU.uRainLens.value = state.rainLens;
      lensU.uRainTime.value = t;
      lensU.uGrain.value = P.grain; lensU.uVig.value = P.vignette; lensU.uCA.value = P.ca; lensU.uDistort.value = P.distortion;
      gradeU.uExposure.value = P.exposure * (1 + f * 0.25 * (1 - I)); gradeU.uKey.value = P.key; gradeU.uMinE.value = P.minE; gradeU.uMaxE.value = P.maxE;
      gradeU.uSat.value = P.saturation; gradeU.uContrast.value = P.contrast;
      adaptU.uRate.value = 1 - Math.exp(-dt * P.adaptRate);
      bloom.strength = P.bloomStrength; bloom.radius = P.bloomRadius; bloom.threshold = P.bloomThreshold;

      // Mapa de alturas para ocluir la lluvia (tejados), al inicio y luego cada cierto tiempo
      state.hmTimer -= dt;
      const root = testScene ? testScene.root : ctx.world?.root;
      if (root && state.hmTimer <= 0) {
        const ok = hm.update(renderer, scene, root, [group, camera, ...(ctx.ghost?.mesh ? [ctx.ghost.mesh] : [])]);
        state.hmDone++;
        state.hmTimer = state.hmDone < 3 ? 1.0 : 15;
        if (!ok) state.hmTimer = 0.5;
      }

      // Vidrios: busca materiales de ventana nuevos de vez en cuando
      state.scanTimer -= dt;
      if (state.scanTimer <= 0) {
        state.scanTimer = 3;
        scene.traverse((o) => {
          if (!o.isMesh) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) if (isGlass(m)) patchRainGlass(m, glassShared);
        });
      }
      testScene?.update?.(dt, t);
    },
  };
  ctx.post = post;
  setQuality(ctx.settings?.quality || 'alta');

  // ---------------------------------------------------------------- escena de prueba
  if (RTEST) {
    import('./testscene.js').then((m) => { testScene = m.createTestScene(ctx); state.hmDone = 0; state.hmTimer = 0; });
  }
  if (params.get('q')) post.setQuality(params.get('q'));
  if (params.get('san')) ctx.player && (ctx.player.sanity = +params.get('san'));
  if (params.get('hunt') === '1') state.huntTarget = 1;
  if (params.get('flash') === '1') { state.nextFlash = 2.6; }
  if (params.get('aodbg') === '1') { compPass.material.defines.AO_DEBUG = 1; P.minE = P.maxE = 1; P.key = 1; }
  return post;
}

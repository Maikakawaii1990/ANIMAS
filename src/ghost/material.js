import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

// Material del fantasma: PBR estándar (recibe la linterna y las luces de la casa) con inyección de shader:
//  - vértices: ondeo de tela/pelo (atributo aSway), viento de desplazamiento, cortes de interferencia horizontales
//  - fragmentos: disolución por ruido (uReveal), translucidez granulada de estática (uDensity), borde de la
//    disolución incandescente, fresnel espectral, bandas de interferencia y deshilachado de bajos (atributo aFray).
export function createGhostUniforms() {
  return {
    uTime: { value: 0 },
    uReveal: { value: 1 },      // 0 invisible · 1 entero
    uDensity: { value: 0.93 },  // fracción de píxeles que sobreviven a la estática
    uStatic: { value: 0.15 },   // intensidad de interferencias
    uFlash: { value: 0 },       // destello puntual
    uWind: { value: new THREE.Vector3() },
    uRoot: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Color(0.55, 0.75, 0.9) },
    uGlowAmt: { value: 0.6 },
  };
}

export function makeGhostMaterial(U, opts = {}) {
  const m = new (opts.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    color: opts.color ?? 0xffffff,
    map: opts.map || null,
    normalMap: opts.normalMap || null,
    roughnessMap: opts.roughnessMap || null,
    roughness: opts.roughness ?? 0.85,
    metalness: 0,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: !!opts.vertexColors,
    emissive: new THREE.Color(opts.emissive ?? 0x000000),
    ...(opts.physical ? { sheen: opts.sheen ?? 0, sheenColor: new THREE.Color(0.7, 0.75, 0.8), sheenRoughness: 0.6, clearcoat: opts.clearcoat ?? 0, clearcoatRoughness: 0.35 } : {}),
  });
  if (opts.normalScale) m.normalScale.set(opts.normalScale, opts.normalScale);
  const glowMul = opts.glowMul ?? 1;
  const base = opts.baseGlow ?? 0.02;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.uniforms.uGlowMul = { value: glowMul };
    sh.uniforms.uBase = { value: base };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aSway; attribute float aFray;
        uniform float uTime; uniform float uStatic; uniform vec3 uWind; uniform vec3 uRoot;
        varying vec3 vGPos; varying float vFray; varying float vSway;
        ${GLSL_NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float sw = aSway;
          vec3 p = position;
          vec3 wp0 = (modelMatrix * vec4(p, 1.0)).xyz - uRoot;
          float t = uTime;
          vec3 d = vec3(
            snoise(wp0 * 2.3 + vec3(0.0, t * 0.45, t * 0.1)),
            snoise(wp0 * 1.9 + vec3(t * 0.3, 0.0, 3.1)) * 0.35,
            snoise(wp0 * 2.1 + vec3(5.2, t * 0.38, 0.0)));
          vec3 wl = inverse(mat3(modelMatrix)) * (d * 0.075 * sw + uWind * sw * sw);
          transformed += wl;
          // cortes de interferencia: franjas que saltan de lado
          float slice = floor(wp0.y * 22.0);
          float tk = floor(t * 16.0);
          float g = step(0.992 - uStatic * 0.09, ghash1(slice * 7.13 + tk * 1.7));
          vec3 off = vec3((ghash1(slice + tk * 3.3) - 0.5) * 0.16 * (0.25 + uStatic), 0.0, 0.0);
          transformed += inverse(mat3(modelMatrix)) * off * g;
          vGPos = wp0; vFray = aFray; vSway = sw;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uReveal; uniform float uDensity; uniform float uStatic; uniform float uFlash;
        uniform vec3 uGlow; uniform float uGlowAmt; uniform float uGlowMul; uniform float uBase;
        varying vec3 vGPos; varying float vFray; varying float vSway;
        ${GLSL_NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float gN = snoise(vGPos * 2.6 + vec3(0.0, -uTime * 0.35, 0.0)) * 0.5 + 0.5;
        float gN2 = snoise(vGPos * 11.0 + vec3(uTime * 0.9)) * 0.5 + 0.5;
        float gDis = gN * 0.72 + gN2 * 0.28;
        float gThr = uReveal * 1.25 - 0.12;
        if (gDis > gThr) discard;
        // bajos deshilachados
        if (vFray > 0.001) {
          float fr = snoise(vGPos * vec3(38.0, 5.0, 38.0)) * 0.5 + 0.5;
          float fr2 = snoise(vGPos * vec3(90.0, 14.0, 90.0)) * 0.5 + 0.5;
          if (vFray > 0.25 + fr * 0.6 + fr2 * 0.15) discard;
        }
        // translucidez de estática (grano en pantalla que cambia cada fotograma)
        float gGrain = ghash(gl_FragCoord.xy + fract(uTime * 13.7) * vec2(173.0, 97.0));
        float gBand = 0.5 + 0.5 * sin(vGPos.y * 9.0 - uTime * 3.0);
        if (gGrain > uDensity - gBand * uStatic * 0.25 - gN2 * 0.06) discard;
        float gEdge = smoothstep(gThr - 0.07, gThr, gDis) * step(uReveal, 0.995);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 gV = normalize(vViewPosition);
          float gFr = pow(1.0 - clamp(abs(dot(normal, gV)), 0.0, 1.0), 2.6);
          totalEmissiveRadiance += uGlow * (gFr * uGlowAmt * uGlowMul + uBase);
          totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * gEdge * 2.6;
          float gScan = smoothstep(0.985, 1.0, sin(vGPos.y * 70.0 - uTime * 11.0)) * uStatic;
          totalEmissiveRadiance += uGlow * (gScan * 0.6 + uFlash * step(0.62, gN2) * 1.5);
        }`);
  };
  m.customProgramCacheKey = () => 'ghost' + (opts.physical ? 'P' : 'S');
  return m;
}

// Asegura los atributos aSway / aFray en una geometría
export function ensureAttrs(geo, swayFn = null, frayFn = null) {
  const pos = geo.attributes.position;
  const n = pos.count;
  const sw = new Float32Array(n), fr = new Float32Array(n);
  const v = new THREE.Vector3();
  const uv = geo.attributes.uv;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    const uu = uv ? uv.getX(i) : 0, vv = uv ? uv.getY(i) : 0;
    sw[i] = swayFn ? swayFn(v, uu, vv) : 0;
    fr[i] = frayFn ? frayFn(v, uu, vv) : 0;
  }
  geo.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  geo.setAttribute('aFray', new THREE.BufferAttribute(fr, 1));
  return geo;
}

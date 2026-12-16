// Gotas que resbalan por el cristal de las ventanas: parche onBeforeCompile que perturba la normal
// de cualquier material de vidrio. Se aplica automáticamente a materiales con
// `material.userData.rainGlass = true` o cuyo nombre contenga vidrio/cristal/ventana/glass.
import { NOISE_GLSL } from './sky.js';

const GLASS_RE = /vidrio|cristal|ventana|glass|window/i;
const patched = new WeakSet();

export function isGlass(m) {
  if (!m || patched.has(m) || !m.isMeshStandardMaterial) return false;
  return m.userData?.rainGlass === true || (m.userData?.rainGlass !== false && GLASS_RE.test(m.name || ''));
}

export function patchRainGlass(m, shared) {
  if (patched.has(m)) return;
  patched.add(m);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uRainT = shared.uTime;
    sh.uniforms.uRainWet = shared.uWet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRainW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRainW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRainW; uniform float uRainT, uRainWet;
${NOISE_GLSL}
// Altura de una capa de gotas que resbalan (rejilla con jitter, caída a tirones)
float rainH(vec2 p, float t){
  vec2 g = p * vec2(9.0, 3.0); vec2 id = floor(g); vec2 f = fract(g);
  float n = hash12(id);
  float y = fract(-t * (0.15 + 0.35 * n) + n * 7.0);
  y = y + 0.06 * sin(t * 3.0 + n * 20.0);
  vec2 c = vec2(0.5 + (n - 0.5) * 0.6, y);
  vec2 d = (f - c) * vec2(1.0, 3.0);
  float drop = max(0.0, 1.0 - dot(d, d) * 30.0);
  float trail = smoothstep(0.08, 0.0, abs(f.x - c.x)) * step(c.y, f.y) * (1.0 - smoothstep(c.y, c.y + 0.5, f.y)) * 0.25;
  float st = hash12(floor(p * 34.0)); vec2 sf = fract(p * 34.0) - 0.5;
  float stat = step(0.82, st) * max(0.0, 1.0 - dot(sf, sf) * 9.0) * 0.6;
  return (drop * step(0.3, n) + trail * step(0.3, n) + stat);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 tg = normalize(cross(up, wN) + vec3(1e-4, 0.0, 0.0));
  vec2 pp = vec2(dot(vRainW, tg), vRainW.y);
  float e = 0.004; float t = uRainT;
  float h0 = rainH(pp, t), hx = rainH(pp + vec2(e, 0.0), t), hy = rainH(pp + vec2(0.0, e), t);
  vec2 gr = vec2(hx - h0, hy - h0) / e * 0.012 * uRainWet;
  vec3 wPert = tg * gr.x + up * gr.y;
  normal = normalize(normal - (viewMatrix * vec4(wPert, 0.0)).xyz);
}`);
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => prevKey() + '|animas-rainglass';
  m.needsUpdate = true;
}

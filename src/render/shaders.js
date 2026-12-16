// Shaders de postproceso de ÁNIMAS.
import { NOISE_GLSL } from './sky.js';

export const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ---------------------------------------------------------------------------------------------
// Medición de luminancia (log-media ponderada al centro) para la adaptación ocular.
export const LUM_FRAG = /* glsl */ `
uniform sampler2D tScene; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec2 d = vUv - 0.5; float w = exp(-dot(d, d) * 7.0) + 0.08;
  gl_FragColor = vec4(log(L + 1e-4) * w, w, 0.0, 1.0);
}`;

export const ADAPT_FRAG = /* glsl */ `
uniform sampler2D tLum, tPrev; uniform float uRate, uReset; varying vec2 vUv;
void main(){
  vec2 m = texture2D(tLum, vec2(0.5), 10.0).rg;
  float cur = m.x / max(m.y, 1e-5);
  float prev = texture2D(tPrev, vec2(0.5)).r;
  float v = uReset > 0.5 ? cur : mix(prev, cur, uRate);
  gl_FragColor = vec4(v, 0.0, 0.0, 1.0);
}`;

// ---------------------------------------------------------------------------------------------
// Composición HDR: AO + dispersión volumétrica de la linterna (march con jitter) +
// halos analíticos de bombillas (integral cerrada de 1/d² a lo largo del rayo, recortada por profundidad).
export const COMPOSITE_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tScene, tDepth, tAO;
uniform float uAO, uNear, uFar, uTime, uFrame, uDensity, uSpotOn, uIndoor, uFogBoost;
uniform mat4 uProjInv, uCamWorld; uniform vec3 uCamPos;
uniform vec3 uSpotPos, uSpotDir, uSpotColor; uniform float uSpotCos, uSpotCosIn, uSpotRange;
uniform vec3 uPLPos[4]; uniform vec3 uPLCol[4]; uniform float uPLDensity;
uniform vec3 uFlashCol;
varying vec2 vUv;
${NOISE_GLSL}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  vec4 sc = texture2D(tScene, vUv);
  vec3 col = sc.rgb;
#ifdef USE_AO
  float ao = texture2D(tAO, vUv).r;
  col *= mix(1.0, ao, uAO);
#ifdef AO_DEBUG
  gl_FragColor = vec4(vec3(ao) * 0.6, 1.0); return;
#endif
#endif
  float depth = texture2D(tDepth, vUv).x;
  vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0); vp /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.0)).xyz;
  vec3 rd = wp - uCamPos; float T = length(rd); rd /= T;
  if (depth >= 0.99999) T = 80.0;

  vec3 scatter = vec3(0.0);
#if STEPS > 0
  if (uSpotOn > 0.5) {
    float L = min(T, uSpotRange);
    float j = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803398);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < STEPS; i++) {
      float u = (float(i) + j) / float(STEPS);
      float t = L * u * u;                     // más muestras cerca (1/d²)
      float dt = L * 2.0 * u / float(STEPS);
      vec3 p = uCamPos + rd * t;
      vec3 v = p - uSpotPos; float d2 = dot(v, v); float d = sqrt(d2);
      float c = dot(v / max(d, 1e-4), uSpotDir);
      float cone = smoothstep(uSpotCos, uSpotCosIn, c);
      if (cone <= 0.0) continue;
      float rf = clamp(1.0 - pow(d / uSpotRange, 4.0), 0.0, 1.0);
      float n = vnoise3(p * 1.7 + vec3(0.0, uTime * 0.07, uTime * 0.03)) * 0.75 + vnoise3(p * 5.3 - uTime * 0.11) * 0.5;
      // función de fase HG suave (g=0.3) — la linterna sale casi desde el ojo: retrodispersión tenue
      float cth = dot(v / max(d, 1e-4), -rd);
      float g = 0.3; float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cth, 1.5);
      acc += cone * rf * rf * n * ph / (d2 + 0.35) * dt;
    }
    scatter += uSpotColor * acc * uDensity;
  }
#endif
  // Halos de luces cercanas
  for (int k = 0; k < 4; k++) {
    vec3 lc = uPLCol[k];
    if (lc.r + lc.g + lc.b <= 0.0) continue;
    vec3 m = uPLPos[k] - uCamPos;
    float t0 = dot(m, rd);
    float h = sqrt(max(dot(m, m) - t0 * t0, 0.0025));
    float I = (atan((T - t0) / h) - atan(-t0 / h)) / h;
    scatter += lc * I * uPLDensity;
  }
  col += scatter;
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------------------------------------
// Tonemapping ACES (ajuste de Hill, el mismo de three) + exposición adaptativa + gradación de color.
export const GRADE_FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tAdapt;
uniform float uExposure, uKey, uMinE, uMaxE, uAdaptOn, uSanity, uHunt, uFlicker, uTime, uSat, uContrast;
uniform vec3 uShadowTint, uMidTint, uHighTint;
varying vec2 vUv;
vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 ACES(vec3 c){
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= 1.0 / 0.6; c = IN * c; c = RRTAndODTFit(c); c = OUT * c; return clamp(c, 0.0, 1.0);
}
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float e = uExposure;
  if (uAdaptOn > 0.5) { float Lavg = exp(texture2D(tAdapt, vec2(0.5)).r); e *= clamp(uKey / max(Lavg, 1e-4), uMinE, uMaxE); }
  c *= e;
  c = ACES(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Split-toning: sombras frías verdeazuladas, medios cálidos, altas neutras
  float ws = 1.0 - smoothstep(0.0, 0.18, l);
  float wh = smoothstep(0.35, 0.9, l);
  float wm = clamp(1.0 - ws - wh, 0.0, 1.0);
  c *= mix(vec3(1.0), uShadowTint, ws) * mix(vec3(1.0), uMidTint, wm) * mix(vec3(1.0), uHighTint, wh);
  // Contraste en log alrededor de un gris medio oscuro (respeta negros)
  c = pow(max(c, 0.0), vec3(uContrast)) * pow(0.18, 1.0 - uContrast);
  // Saturación (cordura baja => desaturado)
  float sat = uSat * (1.0 - 0.75 * uSanity) * (1.0 - 0.3 * uHunt);
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, sat);
  c = clamp(c, 0.0, 1.0);
  gl_FragColor = vec4(toSRGB(c), 1.0);
}`;

// ---------------------------------------------------------------------------------------------
// Lente: distorsión de barril, gotas de lluvia en la lente (solo fuera), aberración cromática,
// viñeta (pulsa con cordura baja), interferencia en cacería, parpadeo, grano de película y dithering.
export const LENS_FRAG = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uDistort, uCA, uVig, uGrain, uSanity, uHunt, uFlicker, uRainLens, uRainTime, uFlash;
varying vec2 vUv;
${NOISE_GLSL}
// Gotas en la lente: rejilla de gotas estáticas + gotas que resbalan con estela
vec3 dropLayer(vec2 uv, float t, float scale){
  vec2 aspect = vec2(2.0, 1.0);
  vec2 g = uv * scale * aspect; g.y += t * 0.25;
  vec2 id = floor(g); vec2 st = fract(g) - 0.5;
  float n = hash12(id);
  t += n * 6.2831;
  float w = uv.y * 10.0;
  float x = (n - 0.5) * 0.8 + sin(3.0 * w) * pow(sin(w), 6.0) * 0.45 * (n - 0.5);
  float y = -sin(t + sin(t + sin(t) * 0.5)) * 0.45;
  y -= (st.x - x) * (st.x - x);
  vec2 dp = (st - vec2(x, y)) / aspect;
  float d = length(dp);
  float drop = smoothstep(0.05, 0.03, d);
  float trail = smoothstep(-0.05, 0.05, st.y - y) * smoothstep(0.03, 0.01, abs(st.x - x)) * (1.0 - smoothstep(y, 0.5, st.y));
  float trailDrop = smoothstep(0.02, 0.01, length(vec2(st.x - x, (fract(st.y * 8.0) - 0.5) / 8.0) / aspect)) * trail;
  float exists = step(0.35, n);
  return vec3(dp * (drop + trailDrop * 0.5) * exists, (drop + trailDrop) * exists);
}
float staticDrops(vec2 uv, float t){
  uv *= 40.0; vec2 id = floor(uv); uv = fract(uv) - 0.5;
  vec3 n = vec3(hash12(id), hash12(id + 7.3), hash12(id + 19.1));
  vec2 p = (n.xy - 0.5) * 0.7; float d = length(uv - p);
  float fade = clamp(fract(t * 0.15 + n.z) * 3.0, 0.0, 1.0) * (1.0 - fract(t * 0.15 + n.z));
  return smoothstep(0.3 * n.z, 0.0, d) * fract(n.z * 10.0) * fade * step(0.55, n.x);
}
void main(){
  vec2 uv = vUv;
  vec2 p = uv - 0.5; float asp = uRes.x / uRes.y; vec2 pa = vec2(p.x * asp, p.y);
  float r2 = dot(pa, pa);
  // Distorsión de barril suave (con zoom compensado para no ver bordes)
  float k = uDistort * (1.0 + 0.6 * uSanity);
  vec2 duv = 0.5 + p * (1.0 + k * r2) / (1.0 + k * 0.42 * asp);
  // Interferencia de cacería: bandas horizontales que desplazan la imagen
  float burst = step(0.82, hash12(vec2(floor(uTime * 14.0), 3.1)));
  float band = step(0.93, vnoise(vec2(uv.y * 28.0, uTime * 9.0)));
  duv.x += (hash12(vec2(floor(uv.y * uRes.y / 3.0), floor(uTime * 30.0))) - 0.5) * 0.006 * uHunt * (0.25 + burst);
  duv.x += band * uHunt * 0.012 * burst;
  // Lluvia en la lente
  vec2 rOff = vec2(0.0); float rMask = 0.0;
  if (uRainLens > 0.001) {
    vec2 ruv = vec2(uv.x * asp, uv.y);
    float st = staticDrops(ruv, uRainTime);
    vec3 l1 = dropLayer(ruv, uRainTime, 2.2);
    vec3 l2 = dropLayer(ruv * 1.65 + 1.3, uRainTime * 1.1, 2.2);
    float m = st + l1.z + l2.z;
    vec2 off = l1.xy * 2.0 + l2.xy * 2.0;
    float sx = staticDrops(ruv + vec2(0.0015, 0.0), uRainTime) - st;
    float sy = staticDrops(ruv + vec2(0.0, 0.0015), uRainTime) - st;
    off += vec2(sx, sy) * 0.6;
    rOff = off * uRainLens; rMask = clamp(m, 0.0, 1.0) * uRainLens;
    duv += rOff * 0.9;
  }
  // Aberración cromática radial
  float ca = uCA * (1.0 + 3.0 * uSanity + 4.0 * uHunt) * r2;
  vec2 dir = normalize(p + 1e-5);
  vec3 col;
  col.r = texture2D(tDiffuse, duv - dir * ca).r;
  col.g = texture2D(tDiffuse, duv).g;
  col.b = texture2D(tDiffuse, duv + dir * ca).b;
  // Las gotas atrapan un poco de luz (refracción del cielo) y desenfocan
  if (rMask > 0.0) {
    vec3 blur = (texture2D(tDiffuse, duv + vec2(0.004, 0.0)).rgb + texture2D(tDiffuse, duv - vec2(0.004, 0.0)).rgb + texture2D(tDiffuse, duv + vec2(0.0, 0.006)).rgb) / 3.0;
    col = mix(col, blur * 1.08 + 0.006 + uFlash * 0.05, rMask * 0.65);
  }
  // Viñeta (pulso cardiaco con cordura baja)
  float beat = pow(abs(sin(uTime * 3.6)), 12.0) * 0.6 + pow(abs(sin(uTime * 3.6 + 0.5)), 16.0) * 0.4;
  float vig = uVig * (1.0 + uSanity * (0.6 + 0.5 * beat)) + uHunt * 0.25;
  float vmask = 1.0 - smoothstep(0.25, 1.15, length(pa * vec2(0.92, 1.05)) * (1.0 + vig * 0.6));
  col *= mix(1.0 - vig, 1.0, vmask);
  // Interferencia: ruido en bandas y caída de luminancia
  if (uHunt > 0.001) {
    float sn = hash12(vec2(floor(uv.x * uRes.x * 0.5), floor(uv.y * uRes.y * 0.5)) + fract(uTime * 37.0) * 400.0);
    float lines = 0.5 + 0.5 * sin(uv.y * uRes.y * 1.4 + uTime * 40.0);
    col = mix(col, vec3(sn) * 0.35, uHunt * (0.04 + band * 0.3 * burst));
    col *= 1.0 - uHunt * 0.06 * lines;
  }
  // Parpadeo
  col *= 1.0 - uFlicker * (0.55 + 0.45 * hash12(vec2(floor(uTime * 24.0), 9.0)));
  // Grano de película: gaussiano aprox., más visible en sombras/medios, ligeramente cromático
  vec2 gc = gl_FragCoord.xy + floor(fract(uTime * 24.0) * 24.0) * vec2(97.0, 57.0);
  float g1 = hash12(gc) + hash12(gc + 13.7) + hash12(gc + 41.3) - 1.5;
  float g2 = hash12(gc + 71.1) - 0.5;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  float gw = uGrain * (1.0 + uSanity * 0.8 + uHunt * 1.2) * (0.35 + 1.4 * l * (1.0 - l) + 0.25 * (1.0 - l));
  col += gw * (vec3(g1) * 0.8 + vec3(g2, -g2 * 0.5, g2 * 0.6) * 0.15);
  // Dithering triangular (mata bandas en degradados oscuros)
  col += (hash12(gl_FragCoord.xy * 1.37 + fract(uTime) * 61.0) + hash12(gl_FragCoord.xy + 17.0) - 1.0) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

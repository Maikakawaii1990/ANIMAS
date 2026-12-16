import * as THREE from 'three';
import { LIGHT_GLSL } from './rain.js';
import { NOISE_GLSL } from './sky.js';

// Motas de polvo en suspensión: caja envolvente alrededor de la cámara, movimiento browniano
// en el shader, visibles casi solo dentro del cono de la linterna (dispersión hacia delante).
export function createDust(lightU, count = 2600) {
  const uniforms = {
    ...lightU,
    uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uHalf: { value: 4.5 },
    uScale: { value: 900 }, uIndoor: { value: 1 }, uAmount: { value: 1 },
    uAmbient: { value: new THREE.Color(0.0025, 0.0024, 0.0022) },
  };
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); seed[i] = Math.random(); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */ `
      uniform vec3 uCam; uniform float uTime, uHalf, uScale, uIndoor, uAmount; attribute float aSeed;
      varying vec3 vL; varying float vA;
      uniform vec3 uAmbient;
      ${NOISE_GLSL}
      ${LIGHT_GLSL}
      void main(){
        if (aSeed > uAmount || uIndoor < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float S = uHalf * 2.0;
        vec3 base = position * S;
        float t = uTime * (0.05 + 0.05 * aSeed);
        vec3 drift = vec3(vnoise3(base * 0.6 + vec3(t, 0.0, 0.0)), vnoise3(base * 0.6 + vec3(0.0, t, 7.0)) - 0.62, vnoise3(base * 0.6 + vec3(3.0, 0.0, t))) * 1.6 - 0.8;
        drift.y -= uTime * 0.006;
        vec3 p = base + drift + aSeed * vec3(0.3, 0.0, 0.2) * uTime * 0.02;
        vec3 wp = uCam + mod(p - uCam, S) - uHalf;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        float dist = -mv.z;
        vec3 v = wp - uSpotPos; float cosv = dot(normalize(v), normalize(wp - cameraPosition));
        // Dispersión de Mie aproximada: brillan más cuando la luz viene hacia nosotros o de lado
        vL = spotLight(wp) * (0.5 + 0.5 * cosv * cosv) + uAmbient;
        float size = (0.0035 + 0.006 * aSeed * aSeed) * uScale / max(dist, 0.05);
        gl_PointSize = clamp(size, 1.0, 9.0);
        // Conservación de energía si el punto se recorta a 1 px
        vA = clamp(size / gl_PointSize, 0.0, 1.0) * smoothstep(0.08, 0.45, dist) * (1.0 - smoothstep(uHalf * 0.7, uHalf, dist)) * uIndoor;
        vA *= 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 1.7) + aSeed * 40.0); // titileo al girar
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vL; varying float vA;
      void main(){
        vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c);
        float a = exp(-r2 * 3.2) * vA;
        if (a < 0.002) discard;
        gl_FragColor = vec4(vL * a * 0.05, 1.0);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.name = 'render:polvo';
  points.renderOrder = 11;
  return { points, uniforms };
}

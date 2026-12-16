import * as THREE from 'three';
import { NOISE_GLSL } from './sky.js';

// Lluvia 100% GPU: estelas instanciadas que siguen a la cámara (envoltura modular en el shader),
// ocluidas por un mapa de alturas cenital (tejados/aleros), y salpicaduras sobre la superficie más alta.

// Iluminación compartida con el polvo: linterna (cono) + relámpago + luz ambiente nocturna.
export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uSpotPos, uSpotDir, uSpotColor; uniform float uSpotCos, uSpotCosIn, uSpotRange, uFlash;
vec3 spotLight(vec3 wp){
  vec3 v = wp - uSpotPos; float d2 = dot(v, v); float d = sqrt(d2);
  float c = dot(v / max(d, 1e-4), uSpotDir);
  float cone = smoothstep(uSpotCos, uSpotCosIn, c);
  float rf = clamp(1.0 - pow(d / uSpotRange, 4.0), 0.0, 1.0); rf *= rf;
  return uSpotColor * cone * rf / (d2 + 0.15);
}`;

export const HEIGHT_GLSL = /* glsl */ `
uniform sampler2D uHeight; uniform vec4 uHmRect; uniform vec3 uHmCam; // rect: minX, minZ, sizeX, sizeZ ; cam: topY, near, far
uniform float uHmValid, uGroundY;
float sceneTop(vec2 xz){
  if (uHmValid < 0.5) return uGroundY;
  vec2 uv = (xz - uHmRect.xy) / uHmRect.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return uGroundY;
  float dz = texture2D(uHeight, vec2(uv.x, 1.0 - uv.y)).x;
  if (dz >= 0.9999) return -1e4; // nada debajo
  return uHmCam.x - (uHmCam.y + dz * (uHmCam.z - uHmCam.y));
}`;

export function createHeightmap(size = 512) {
  const depthTexture = new THREE.DepthTexture(size, size);
  depthTexture.type = THREE.FloatType;
  const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture, depthBuffer: true, type: THREE.UnsignedByteType });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const override = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const uniforms = {
    uHeight: { value: depthTexture },
    uHmRect: { value: new THREE.Vector4(-50, -50, 100, 100) },
    uHmCam: { value: new THREE.Vector3(60, 0.1, 200) },
    uHmValid: { value: 0 },
    uGroundY: { value: 0 },
  };
  const box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();

  // hide: objetos a ocultar durante la captura (lluvia, cielo, polvo, mano del jugador…)
  function update(renderer, scene, root, hide) {
    box.setFromObject(root || scene);
    if (box.isEmpty()) return false;
    box.getCenter(c); box.getSize(s);
    const half = Math.min(Math.max(s.x, s.z) * 0.5 + 4, 90);
    const top = box.max.y + 2;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
    cam.near = 0.1; cam.far = Math.max(top - box.min.y + 5, 10);
    cam.position.set(c.x, top, c.z);
    cam.up.set(0, 0, -1);
    cam.lookAt(c.x, top - 1, c.z);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const prevOverride = scene.overrideMaterial, prevAuto = renderer.shadowMap.autoUpdate, prevFog = scene.fog;
    const prevBg = scene.background;
    scene.overrideMaterial = override; renderer.shadowMap.autoUpdate = false; scene.fog = null; scene.background = null;
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(rt); renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.setRenderTarget(prevRT);
    scene.overrideMaterial = prevOverride; renderer.shadowMap.autoUpdate = prevAuto; scene.fog = prevFog; scene.background = prevBg;
    hide.forEach((o, i) => { o.visible = vis[i]; });
    // up = -Z  =>  v de la textura crece hacia -Z; la convención de sceneTop (1-uv.y) lo compensa
    uniforms.uHmRect.value.set(c.x - half, c.z - half, half * 2, half * 2);
    uniforms.uHmCam.value.set(top, cam.near, cam.far);
    uniforms.uHmValid.value = 1;
    uniforms.uGroundY.value = box.min.y;
    return true;
  }
  return { update, uniforms, rt };
}

export function createRain(lightU, heightU, count = 12000) {
  const uniforms = {
    ...lightU, ...heightU,
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uBox: { value: new THREE.Vector3(14, 9, 14) },     // semiextensión x, y(alto), z
    uVel: { value: new THREE.Vector3(1.1, -9.5, 0.6) },
    uLen: { value: 0.55 },
    uWidth: { value: 0.0035 },
    uPix: { value: 0.0015 },                          // tamaño de píxel a 1 m (rad)
    uAmount: { value: 1 },
    uAmbient: { value: new THREE.Color(0.045, 0.055, 0.075) },
  };
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */ `
      uniform vec3 uCam, uBox, uVel; uniform float uTime, uLen, uWidth, uPix, uAmount;
      attribute vec4 aSeed;
      varying vec2 vC; varying float vA; varying vec3 vW;
      ${HEIGHT_GLSL}
      void main(){
        if (aSeed.w > uAmount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float sp = 0.85 + 0.3 * aSeed.w;
        vec3 vel = uVel * sp;
        vec3 B = uBox;
        vec3 travel = vel * uTime;
        vec3 wp;
        wp.x = uCam.x + mod(aSeed.x * 2.0 * B.x + travel.x - uCam.x, 2.0 * B.x) - B.x;
        wp.z = uCam.z + mod(aSeed.z * 2.0 * B.z + travel.z - uCam.z, 2.0 * B.z) - B.z;
        wp.y = uCam.y + mod(aSeed.y * 2.0 * B.y + travel.y - uCam.y, 2.0 * B.y) - B.y;
        // Oclusión por tejados: si estamos bajo la superficie más alta, fuera
        if (wp.y < sceneTop(wp.xz) + 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 dir = normalize(vel);
        vec3 toCam = cameraPosition - wp;
        float dist = length(toCam);
        vec3 side = normalize(cross(dir, toCam));
        float w = max(uWidth, dist * uPix * 0.9);
        float energy = uWidth / w;
        vec3 p = wp - dir * uLen * sp * position.y + side * w * position.x;
        vW = wp;
        vC = position.xy;
        float fade = smoothstep(0.25, 1.2, dist) * (1.0 - smoothstep(B.x * 0.6, B.x, length(wp.xz - uCam.xz)));
        vA = energy * fade;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uAmbient;
      varying vec2 vC; varying float vA; varying vec3 vW;
      ${LIGHT_GLSL}
      void main(){
        float across = 1.0 - abs(vC.x);
        float along = smoothstep(0.0, 0.25, vC.y) * smoothstep(1.0, 0.55, vC.y);
        float a = across * across * along * vA;
        vec3 L = uAmbient + vec3(0.55, 0.62, 0.85) * uFlash * 0.9 + spotLight(vW) * 0.12;
        gl_FragColor = vec4(L * a * 0.55, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'render:lluvia';
  mesh.renderOrder = 10;
  return { mesh, uniforms, geo, setCount(n) { geo.instanceCount = Math.min(n, count); } };
}

export function createSplashes(lightU, heightU, count = 1400) {
  const uniforms = {
    ...lightU, ...heightU,
    uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uRadius: { value: 12 },
    uAmbient: { value: new THREE.Color(0.05, 0.06, 0.08) }, uAmount: { value: 1 },
  };
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  const seeds = new Float32Array(count * 2);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 2));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      uniform vec3 uCam; uniform float uTime, uRadius, uAmount; attribute vec2 aSeed;
      varying vec2 vC; varying float vPh; varying vec3 vW; varying float vFade;
      ${HEIGHT_GLSL}
      ${NOISE_GLSL}
      void main(){
        if (aSeed.y > uAmount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float T = 0.45 + 0.35 * aSeed.y;
        float k = uTime / T + aSeed.x * 17.0;
        float cyc = floor(k); float ph = fract(k);
        vec2 r = vec2(hash12(vec2(cyc, aSeed.x * 113.0)), hash12(vec2(aSeed.y * 71.0, cyc + 3.7))) * 2.0 - 1.0;
        vec2 xz = floor(uCam.xz) + r * uRadius;
        float y = sceneTop(xz);
        if (y < -1e3 || y > uCam.y + 6.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float s = mix(0.012, 0.085, sqrt(ph));
        vec3 wp = vec3(xz.x, y + 0.012, xz.y);
        vW = wp; vC = position.xz; vPh = ph;
        vFade = 1.0 - smoothstep(uRadius * 0.55, uRadius, length(xz - uCam.xz));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp + vec3(position.x, 0.0, position.z) * s, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uAmbient;
      varying vec2 vC; varying float vPh; varying vec3 vW; varying float vFade;
      ${LIGHT_GLSL}
      void main(){
        float r = length(vC);
        float ring = smoothstep(0.62, 0.86, r) * smoothstep(1.0, 0.88, r);
        float dot0 = smoothstep(0.45, 0.0, r) * smoothstep(0.25, 0.0, vPh);
        float a = (ring * (1.0 - vPh) * (1.0 - vPh) + dot0 * 1.5) * vFade;
        vec3 L = uAmbient + vec3(0.55, 0.62, 0.85) * uFlash + spotLight(vW) * 0.25;
        gl_FragColor = vec4(L * a * 0.6, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'render:salpicaduras';
  mesh.renderOrder = 9;
  return { mesh, uniforms, setCount(n) { geo.instanceCount = Math.min(n, count); } };
}

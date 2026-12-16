import * as THREE from 'three';

// Cielo nocturno de tormenta: cúpula que sigue a la cámara, nubes fBm animadas en dos capas,
// luna difusa tras las nubes y relámpagos que iluminan las nubes desde dentro.
export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y); }
float vnoise3(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f*f*(3.0-2.0*f);
  float a = mix(mix(hash13(i), hash13(i+vec3(1,0,0)), u.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), u.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z); }
`;

export function createSky() {
  const uniforms = {
    uTime: { value: 0 },
    uFlash: { value: 0 },            // relámpago 0..1+
    uFlashDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.35, 0.42, -0.84).normalize() },
    uHorizon: { value: new THREE.Color(0.010, 0.013, 0.019) },
    uZenith: { value: new THREE.Color(0.006, 0.008, 0.013) },
    uCloudLit: { value: new THREE.Color(0.060, 0.072, 0.098) },
    uWind: { value: new THREE.Vector2(0.010, 0.004) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        vec4 p = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // en el plano lejano
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFlash; uniform vec3 uFlashDir, uMoonDir, uHorizon, uZenith, uCloudLit; uniform vec2 uWind;
      varying vec3 vDir;
      ${NOISE_GLSL}
      float fbm(vec2 p){ float a = 0.5, s = 0.0; mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
        for(int i=0;i<5;i++){ s += a * vnoise(p); p = r * p; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, h));
        // Proyección sobre el plano de nubes
        vec2 cp = d.xz / (max(h, 0.0) + 0.12);
        float t = uTime;
        vec2 q = cp * 0.55 + uWind * t * 6.0;
        float warp = fbm(q * 0.6 + vec2(t * 0.012, -t * 0.007));
        float c1 = fbm(q + warp * 1.6);
        float c2 = fbm(q * 2.3 - uWind * t * 9.0 + 4.1);
        float dens = smoothstep(0.30, 0.78, c1 * 0.75 + c2 * 0.35);
        float thin = 1.0 - dens;
        // Luna: disco + halo atravesando las nubes finas
        float md = max(dot(d, uMoonDir), 0.0);
        float disc = smoothstep(0.99955, 0.99975, md);
        float halo = pow(md, 90.0) * 0.55 + pow(md, 12.0) * 0.12 + pow(md, 3.0) * 0.03;
        vec3 moonCol = vec3(0.62, 0.70, 0.86);
        col += moonCol * halo * (0.25 + 0.75 * thin) * 0.35;
        col += moonCol * disc * pow(thin, 3.0) * 1.6;
        // Nubes: base oscura, bordes iluminados por la luna, panza más clara cerca de la luna
        vec3 cloudBase = uZenith * 0.75;
        vec3 cloudLit = uCloudLit * (0.35 + 1.4 * pow(md, 6.0));
        float edge = smoothstep(0.15, 0.55, dens) * (1.0 - smoothstep(0.55, 1.0, dens));
        vec3 cloud = mix(cloudBase, cloudLit, edge * 0.8 + 0.2 * c2);
        float cloudMask = dens * smoothstep(-0.02, 0.10, h);
        col = mix(col, cloud, cloudMask);
        // Relámpago: ilumina las nubes desde dentro, más fuerte en su dirección
        float fd = max(dot(d, uFlashDir), 0.0);
        float flashShape = (pow(fd, 6.0) * 2.2 + 0.25) * (0.35 + dens * 1.2) * (0.6 + c2);
        col += vec3(0.55, 0.62, 0.85) * uFlash * flashShape;
        // Bajo el horizonte: neblina
        col = mix(col, uHorizon * (1.0 + uFlash * 3.0), smoothstep(0.06, -0.04, h));
        // Pequeño dither para evitar bandas en un cielo tan oscuro
        col += (hash12(gl_FragCoord.xy + fract(t) * 91.0) - 0.5) / 512.0;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000; // tras los opacos: el test de profundidad descarta lo tapado
  mesh.name = 'render:cielo';
  return { mesh, uniforms };
}

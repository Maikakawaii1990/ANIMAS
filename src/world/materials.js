import * as THREE from 'three';
import * as T from './textures.js';

// Biblioteca de materiales PBR. `tile` = metros que cubre una repetición de la textura.
function applyRepeat(set, tu, tv) {
  const out = {};
  for (const k of ['map', 'normalMap', 'orm']) {
    if (!set[k]) continue;
    const t = set[k].clone(); t.repeat.set(1 / tu, 1 / tv); t.needsUpdate = true; out[k] = t;
  }
  return out;
}

function std(set, tu, tv, opts = {}) {
  const t = applyRepeat(set, tu, tv);
  const { normalScale = 1, metal = false, physical = false, ...rest } = opts;
  const P = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new P({
    map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, aoMap: t.orm, aoMapIntensity: 1,
    metalnessMap: metal ? t.orm : null, metalness: metal ? 1 : 0, roughness: 1,
    normalScale: new THREE.Vector2(normalScale, normalScale), ...rest,
  });
  return m;
}

export function createMaterials(quality = 'alta') {
  const q = quality === 'baja' ? 0.5 : 1;
  const S = (n) => Math.max(128, Math.round(n * q));
  T.setAnisotropy(quality === 'baja' ? 4 : 8);
  const t0 = performance.now();
  const tex = {
    granite: T.graniteAshlar({ W: S(2048), seed: 3 }),
    graniteSolid: T.graniteAshlar({ W: S(1024), seed: 9, rowsMin: 4, rowsMax: 4, minLen: 4, maxLen: 4, joint: -1, moss: 0.25 }),
    graniteInt: T.graniteAshlar({ W: S(1024), seed: 13, rowsMin: 0.25, rowsMax: 0.45, minLen: 0.3, maxLen: 0.7, joint: 0.02, moss: 0.8 }),
    stoneFloor: T.stoneFloor({ W: S(1024), seed: 11 }),
    planks: T.woodPlanks({ W: S(2048), seed: 21 }),
    plaster: T.plaster({ W: S(2048), H: S(1024), seed: 41 }),
    plasterB: T.plaster({ W: S(2048), H: S(1024), seed: 45, tint: [0.74, 0.72, 0.66], damp: 1.3, peel: 1.4 }),
    ceiling: T.plaster({ W: S(1024), H: S(1024), seed: 47, ceiling: true, peel: 0.6, tint: [0.78, 0.76, 0.7] }),
    wpGreen: T.wallpaper({ W: S(2048), H: S(1024), seed: 51, bg: '#3d4a3a', fg: '#56664f', accent: '#263024' }),
    wpRose: T.wallpaper({ W: S(2048), H: S(1024), seed: 55, bg: '#8a6a62', fg: '#a88a7c', accent: '#5e4540' }),
    wpRed: T.wallpaper({ W: S(2048), H: S(1024), seed: 57, bg: '#4a1f1c', fg: '#64302a', accent: '#2d1210' }),
    slate: T.slateRoof({ W: S(1024), seed: 61 }),
    ground: T.groundGrass({ W: S(1024), seed: 71 }),
    gravel: T.gravel({ W: S(1024), seed: 81 }),
    barkOak: T.bark({ W: S(512), H: S(1024), seed: 91 }),
    barkEuc: T.bark({ W: S(512), H: S(1024), seed: 95, base: [0.42, 0.38, 0.33], peeling: 1 }),
    wood: T.woodGrain({ W: S(1024), seed: 31 }),
    woodRough: T.woodGrain({ W: S(1024), seed: 35, varnish: 0.7 }),
    painted: T.paintedWood({ W: S(512), seed: 121 }),
    iron: T.wroughtIron({ W: S(512), seed: 101 }),
    copper: T.copper({ W: S(512), seed: 111 }),
    linen: T.linen({ W: S(512), seed: 131 }),
    velvet: T.velvet({ W: S(512), seed: 141 }),
    velvetGreen: T.velvet({ W: S(512), seed: 143, color: [0.1, 0.2, 0.15] }),
    hydro: T.hydraulicTile({ W: S(1024), seed: 151 }),
    wallTile: T.wallTile({ W: S(1024), seed: 161 }),
    gold: T.oldGold({ W: S(512), seed: 171 }),
    rugA: T.rug({ W: S(768), H: S(1152), seed: 181 }),
    rugB: T.rug({ W: S(768), H: S(1152), seed: 185, palette: ['#22303a', '#5a1a16', '#a08550', '#15100c'] }),
  };
  const genMs = performance.now() - t0;

  const M = {
    granite: std(tex.granite, 4, 4, { normalScale: 1.2 }),
    graniteDark: std(tex.granite, 4, 4, { normalScale: 1.2, color: 0xb8b4ac }),
    graniteSolid: std(tex.graniteSolid, 2, 2, { normalScale: 1 }),
    graniteInt: std(tex.graniteInt, 2, 2, { normalScale: 1.3 }),
    stoneFloor: std(tex.stoneFloor, 3, 3, { normalScale: 1 }),
    stoneFloorDark: std(tex.stoneFloor, 2.4, 2.4, { normalScale: 1.2, color: 0x8a8478 }),
    planks: std(tex.planks, 4, 4, { normalScale: 0.8 }),
    planksDark: std(tex.planks, 4, 4, { normalScale: 0.8, color: 0x9a8270 }),
    plaster: std(tex.plaster, 6, 3.3, { normalScale: 0.8 }),
    plasterB: std(tex.plasterB, 6, 3.3, { normalScale: 0.8 }),
    plasterChapel: std(tex.plaster, 6, 3.3, { normalScale: 0.8, color: 0xf0ece4 }),
    plasterKitchen: std(tex.plasterB, 6, 3.3, { normalScale: 0.9, color: 0xc9bba6 }),
    ceiling: std(tex.ceiling, 3, 3, { normalScale: 0.6 }),
    wpGreen: std(tex.wpGreen, 4, 3.3, { normalScale: 0.7 }),
    wpRose: std(tex.wpRose, 4, 3.3, { normalScale: 0.7 }),
    wpRed: std(tex.wpRed, 4, 3.3, { normalScale: 0.7 }),
    slate: std(tex.slate, 2, 2, { normalScale: 1.4 }),
    ground: std(tex.ground, 6, 6, { normalScale: 1, vertexColors: true }),
    gravel: std(tex.gravel, 1.6, 1.6, { normalScale: 1.4 }),
    barkOak: std(tex.barkOak, 1, 2, { normalScale: 1.5 }),
    barkEuc: std(tex.barkEuc, 1, 2, { normalScale: 1.2 }),
    wood: std(tex.wood, 1.2, 1.2, { color: 0x6b4a34 }),          // nogal oscuro barnizado
    woodMid: std(tex.wood, 1.2, 1.2, { color: 0x9c7352 }),       // castaño
    woodDark: std(tex.wood, 1.2, 1.2, { color: 0x3e2a1e }),      // ébano/roble oscuro
    beam: std(tex.woodRough, 1.5, 1.5, { color: 0x5a4130, normalScale: 2 }),
    painted: std(tex.painted, 1, 1, { normalScale: 0.8 }),
    paintedGreen: std(tex.painted, 1, 1, { normalScale: 0.8, color: 0x5d7262 }),
    iron: std(tex.iron, 0.5, 0.5, { metal: true }),
    copper: std(tex.copper, 0.4, 0.4, { metal: true }),
    linen: std(tex.linen, 1, 1, { side: THREE.DoubleSide }),
    linenWhite: std(tex.linen, 0.8, 0.8, { color: 0xffffff }),
    velvet: std(tex.velvet, 0.6, 0.6),
    velvetGreen: std(tex.velvetGreen, 0.6, 0.6),
    hydro: std(tex.hydro, 2, 2, { normalScale: 0.6 }),
    wallTile: std(tex.wallTile, 1, 1, { normalScale: 0.7 }),
    gold: std(tex.gold, 0.5, 0.5, { metal: true, color: 0xffe2a8 }),
    rugA: std(tex.rugA, 1, 1, { normalScale: 0.8 }),
    rugB: std(tex.rugB, 1, 1, { normalScale: 0.8 }),
    // materiales sin textura
    brass: new THREE.MeshStandardMaterial({ color: 0xb08a48, metalness: 1, roughness: 0.38 }),
    porcelain: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.18 }),
    enamel: new THREE.MeshStandardMaterial({ color: 0xe2e0d6, roughness: 0.25 }),
    enamelDark: new THREE.MeshStandardMaterial({ color: 0x23302c, roughness: 0.3 }),
    blackIron: new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0.7, roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85 }),
    wax: new THREE.MeshPhysicalMaterial({ color: 0xefe6cf, roughness: 0.55, sheen: 0.3, thickness: 0.5 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0x9aa0a0, metalness: 1, roughness: 0.08 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd0d4, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, specularIntensity: 1, ior: 1.5, side: THREE.DoubleSide }),
    glassDirty: new THREE.MeshPhysicalMaterial({ color: 0x9aa89a, metalness: 0, roughness: 0.22, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
    bottleGreen: new THREE.MeshPhysicalMaterial({ color: 0x1d3a22, roughness: 0.12, transparent: true, opacity: 0.75 }),
    blackCloth: new THREE.MeshStandardMaterial({ color: 0x0e0d0d, roughness: 0.95 }),
    shade: new THREE.MeshStandardMaterial({ color: 0xd8c7a3, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x000000 }),
    dollFace: new THREE.MeshStandardMaterial({ color: 0xe9ddd0, roughness: 0.35 }),
    dollDress: new THREE.MeshStandardMaterial({ color: 0x6b2d3a, roughness: 0.9 }),
    soot: new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: 0x220a02 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xd9cfb6, roughness: 0.9 }),
    vanPaint: new THREE.MeshPhysicalMaterial({ color: 0xd9dad4, roughness: 0.35, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    vanTrim: new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.7 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1, roughness: 0.15 }),
    plasticGrey: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.6 }),
    caseOrange: new THREE.MeshStandardMaterial({ color: 0x9a4a1a, roughness: 0.5 }),
    caseBlack: new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.5 }),
    floorRubber: new THREE.MeshStandardMaterial({ color: 0x2a2b2c, roughness: 0.9 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 }),
    redLens: new THREE.MeshStandardMaterial({ color: 0x5a0808, roughness: 0.2, emissive: 0x3a0000, emissiveIntensity: 1 }),
    headLens: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, emissive: 0xfff1d6, emissiveIntensity: 3 }),
    wicker: new THREE.MeshStandardMaterial({ color: 0x6a4e2e, roughness: 0.9 }),
    leaf: null,
  };
  M.genMs = genMs;
  M._tex = tex;
  return M;
}

// Material de bombilla emisiva (uno por luz para poder encender/apagar)
export function bulbMaterial(color = 0xffc883) {
  return new THREE.MeshStandardMaterial({ color: 0x2a2520, emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.2 });
}

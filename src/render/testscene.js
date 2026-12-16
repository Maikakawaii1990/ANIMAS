import * as THREE from 'three';

// Escena de calibración de RENDER (?rtest=1). Una estancia de pazo con ventana y puerta al exterior,
// muebles variados, bombilla colgante, suelo exterior mojado, cruceiro y linterna de prueba.
// Parámetros: rfl=0 apaga la linterna; bulb=0 apaga la bombilla; rfli=<cd> intensidad de linterna.

function canvasTex(w, h, draw, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noiseFill(g, w, h, base, amp, n = 20000, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = (Math.random() - 0.5) * amp;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(Math.random() * w, Math.random() * h, size * Math.random() + 0.5, size * Math.random() + 0.5);
  }
}

export function createTestScene(ctx) {
  const { scene, camera } = ctx;
  const params = ctx.params;
  const root = new THREE.Group(); root.name = 'rtest';
  scene.add(root);

  // Texturas
  const plaster = canvasTex(512, 512, (g, w, h) => {
    noiseFill(g, w, h, '#8f877a', 0.18, 40000, 3);
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(60,50,35,${Math.random() * 0.12})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 90, 10 + Math.random() * 60, 0, 0, 7); g.fill(); }
  }, [2, 1]);
  const wood = canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const y = i * h / 8; const b = 70 + Math.random() * 30;
      g.fillStyle = `rgb(${b},${b * 0.62},${b * 0.38})`; g.fillRect(0, y, w, h / 8);
      for (let k = 0; k < 120; k++) { g.strokeStyle = `rgba(30,15,5,${Math.random() * 0.25})`; g.beginPath(); const yy = y + Math.random() * h / 8; g.moveTo(0, yy); g.bezierCurveTo(w / 3, yy + Math.random() * 6 - 3, 2 * w / 3, yy + Math.random() * 6 - 3, w, yy); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, y, w, 2);
    }
  }, [3, 3]);
  const woodRough = canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#a0a0a0', 0.4, 8000, 4), [3, 3], false);
  const stone = canvasTex(512, 512, (g, w, h) => {
    noiseFill(g, w, h, '#6b6a66', 0.3, 50000, 3);
    g.strokeStyle = 'rgba(20,20,20,0.7)'; g.lineWidth = 4;
    for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 64) % 2 * 64; x < w; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
  }, [4, 4]);

  const mPlaster = new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.92, color: 0xcfc6b5 });
  const mWood = new THREE.MeshStandardMaterial({ map: wood, roughnessMap: woodRough, roughness: 0.6, color: 0xffffff });
  const mDark = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.55, map: wood });
  const mStone = new THREE.MeshStandardMaterial({ map: stone, roughness: 0.85, color: 0x9a988f });
  const mWet = new THREE.MeshStandardMaterial({ map: stone, roughness: 0.28, color: 0x4a4a47, metalness: 0.0 });
  const mMetal = new THREE.MeshStandardMaterial({ color: 0x9a8f80, roughness: 0.3, metalness: 1 });
  const mCloth = new THREE.MeshStandardMaterial({ color: 0x5a1e1a, roughness: 1 });
  const mGlass = new THREE.MeshPhysicalMaterial({ name: 'vidrio_ventana', color: 0xffffff, roughness: 0.04, metalness: 0, transmission: 0, transparent: true, opacity: 0.12, envMapIntensity: 1.5 });

  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, ry) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry);

  // Estancia: x[-4,4] z[-3,3] y[0,3]. Ventana en la pared +X, puerta en la pared -Z (hacia el exterior)
  const W = 8, D = 6, H = 3, T = 0.3;
  box(W, 0.1, D, mWood, 0, -0.05, 0).material = mWood;
  box(W + 2 * T, 0.2, D + 2 * T, mPlaster, 0, H + 0.1, 0);
  box(W + 2 * T, H, T, mPlaster, 0, H / 2, D / 2 + T / 2);                  // +Z
  box(T, H, D, mPlaster, -W / 2 - T / 2, H / 2, 0);                          // -X
  // +X con ventana (hueco 1.4 x 1.4 en z∈[-0.7,0.7], y∈[0.9,2.3])
  box(T, 0.9, D, mPlaster, W / 2 + T / 2, 0.45, 0);
  box(T, H - 2.3, D, mPlaster, W / 2 + T / 2, 2.3 + (H - 2.3) / 2, 0);
  box(T, 1.4, (D - 1.4) / 2, mPlaster, W / 2 + T / 2, 1.6, -(1.4 / 2 + (D - 1.4) / 4));
  box(T, 1.4, (D - 1.4) / 2, mPlaster, W / 2 + T / 2, 1.6, (1.4 / 2 + (D - 1.4) / 4));
  const glass = box(0.02, 1.4, 1.4, mGlass, W / 2 + 0.05, 1.6, 0); glass.castShadow = false;
  box(0.06, 1.4, 0.06, mDark, W / 2 + 0.05, 1.6, 0); box(0.06, 0.06, 1.4, mDark, W / 2 + 0.05, 1.6, 0);
  // -Z con puerta (hueco 1.2 x 2.2 en x∈[1.2,2.4])
  box(5.2 + T, H, T, mPlaster, -4 - T + (5.2 + T) / 2, H / 2, -D / 2 - T / 2);
  box(1.6 + T, H, T, mPlaster, 2.4 + (1.6 + T) / 2, H / 2, -D / 2 - T / 2);
  box(1.2, H - 2.2, T, mPlaster, 1.8, 2.2 + (H - 2.2) / 2, -D / 2 - T / 2);
  // Zócalo y vigas
  for (const z of [-2, 0, 2]) box(W, 0.22, 0.18, mDark, 0, H - 0.11, z);

  // Muebles
  box(1.8, 0.06, 0.9, mDark, -1.2, 0.78, 0.6);
  for (const [x, z] of [[-2, 0.2], [-0.4, 0.2], [-2, 1.0], [-0.4, 1.0]]) box(0.07, 0.75, 0.07, mDark, x, 0.375, z);
  const chair = (x, z, r) => { box(0.45, 0.05, 0.45, mDark, x, 0.46, z, r); box(0.45, 0.55, 0.05, mDark, x + Math.sin(r) * -0.2, 0.75, z + Math.cos(r) * -0.2, r); for (const [a, b] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) box(0.04, 0.46, 0.04, mDark, x + a, 0.23, z + b, r); };
  chair(-1.2, -0.2, 0); chair(-0.2, 0.7, -Math.PI / 2);
  // Estantería con libros
  box(1.6, 2.2, 0.4, mDark, -3.75, 1.1, -1.5, Math.PI / 2).material = mDark;
  for (let s = 0; s < 4; s++) for (let i = 0; i < 9; i++) {
    const h = 0.22 + Math.random() * 0.1; const c = new THREE.Color().setHSL(Math.random() * 0.1, 0.4, 0.12 + Math.random() * 0.1);
    box(0.28, h, 0.06, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }), -3.55, 0.3 + s * 0.5 + h / 2, -2.1 + i * 0.09 + Math.random() * 0.02);
  }
  add(new THREE.SphereGeometry(0.16, 48, 24), mMetal, -1.6, 0.97, 0.6);
  add(new THREE.CylinderGeometry(0.05, 0.07, 0.25, 24), mMetal, -0.8, 0.94, 0.5);
  box(1.2, 0.5, 0.8, mCloth, 2.6, 0.25, 2.2); box(1.2, 0.5, 0.15, mCloth, 2.6, 0.7, 2.6);
  const crate = box(0.5, 0.5, 0.5, mWood, 3.2, 0.25, -2.2, 0.4);
  // Bombilla colgante
  const bulbOn = params.get('bulb') !== '0';
  const cord = box(0.01, 0.6, 0.01, mDark, -1.2, H - 0.3, 0.6); cord.castShadow = false;
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffb36b, emissiveIntensity: bulbOn ? 40 : 0 });
  const bulbMesh = add(new THREE.SphereGeometry(0.045, 16, 12), bulbMat, -1.2, H - 0.65, 0.6); bulbMesh.castShadow = false;
  const bulb = new THREE.PointLight(0xffb070, +(params.get('bulbi') || 14), 12, 2);
  bulb.position.set(-1.2, H - 0.72, 0.6); bulb.castShadow = true; bulb.shadow.mapSize.set(1024, 1024); bulb.shadow.bias = -0.002; bulb.shadow.radius = 4;
  bulb.visible = bulbOn;
  root.add(bulb);

  // Exterior
  const ground = add(new THREE.PlaneGeometry(80, 80), mWet, 0, -0.06, 0); ground.rotation.x = -Math.PI / 2; ground.material.map = stone.clone(); ground.material.map.repeat.set(20, 20); ground.material.map.needsUpdate = true;
  // porche bajo la puerta (tejadillo)
  box(2.2, 0.08, 1.6, mDark, 1.8, 2.6, -3.95);
  // cruceiro
  box(0.9, 0.3, 0.9, mStone, 4, 0.15, -9); box(0.22, 3.2, 0.22, mStone, 4, 1.9, -9); box(0.9, 0.18, 0.18, mStone, 4, 3.0, -9);
  for (let i = 0; i < 6; i++) { const tr = add(new THREE.CylinderGeometry(0.15, 0.25, 7, 10), mDark, -8 + i * 4.5 + Math.random(), 3.5, -16 - Math.random() * 6); tr.material = mDark; }
  // farol exterior en la puerta (con halo volumétrico)
  const porch = new THREE.PointLight(0xffa860, 6, 10, 2); porch.position.set(2.8, 2.3, -3.6); porch.userData.volumetric = true;
  const porchMesh = add(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffa860, emissiveIntensity: 25 }), 2.8, 2.3, -3.6); porchMesh.castShadow = false;
  root.add(porch);

  // Linterna de prueba (hija de la cámara)
  const flOn = params.get('rfl') !== '0';
  const flashlight = new THREE.SpotLight(0xfff2e0, +(params.get('rfli') || 60), 22, 0.42, 0.6, 2);
  flashlight.position.set(0.14, -0.12, 0.05);
  flashlight.target.position.set(0.0, -0.05, -1);
  flashlight.castShadow = true; flashlight.shadow.mapSize.set(1024, 1024); flashlight.shadow.bias = -0.0005; flashlight.shadow.radius = 2;
  flashlight.shadow.camera.near = 0.1;
  flashlight.visible = flOn;
  camera.add(flashlight, flashlight.target);

  const roomBox = new THREE.Box3(new THREE.Vector3(-4, -0.5, -3), new THREE.Vector3(4, 3, 3));
  const room = { id: 'prueba', name: 'Sala de pruebas', box: roomBox, lights: [bulb], floorY: 0 };
  let hidden = false;
  return {
    root, flashlight, lights: [bulb, porch], room,
    roomAt: (p) => (roomBox.containsPoint(p) ? room : null),
    update() {
      if (!hidden && ctx.world?.root) {
        hidden = true;
        for (const o of scene.children) {
          if (o === root || o.name === 'render:fx' || o.isDirectionalLight || o === ctx.player?.body || (o.isObject3D && o.parent === scene && o === ctx.post?.moon?.target)) continue;
          o.visible = false;
        }
      }
    },
  };
}

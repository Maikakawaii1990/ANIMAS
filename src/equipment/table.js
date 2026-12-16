import * as THREE from 'three';
import { mat, rbox, add, cyl, lathe } from './lib/mat.js';

// Mesa plegable de equipo junto a la furgoneta, con todo el material encima (recogible con E).
export function createTable(ctx, items, placeAt) {
  const root = new THREE.Group();
  root.name = 'mesa_equipo';
  const W = 1.5, D = 0.62, H = 0.74;
  // tablero contrachapado con canto de aluminio
  const top = add(root, rbox(W, 0.025, D, 0.006, 2), mat('wood', { color: 0x8a6a45 }), [0, H, 0]);
  top.castShadow = true; top.receiveShadow = true;
  add(root, rbox(W + 0.012, 0.03, 0.012, 0.003, 2), mat('alu'), [0, H - 0.003, D / 2]);
  add(root, rbox(W + 0.012, 0.03, 0.012, 0.003, 2), mat('alu'), [0, H - 0.003, -D / 2]);
  add(root, rbox(0.012, 0.03, D, 0.003, 2), mat('alu'), [W / 2, H - 0.003, 0]);
  add(root, rbox(0.012, 0.03, D, 0.003, 2), mat('alu'), [-W / 2, H - 0.003, 0]);
  // patas en tijera
  const leg = cyl(0.011, 0.011, 1, 12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const l = add(root, leg, mat('alu', { color: 0x7d8086 }), [sx * (W / 2 - 0.12), H / 2, sz * 0.12], [sz * 0.42, 0, 0], [1, H / Math.cos(0.42) * 0.98, 1]);
      l.castShadow = true;
      add(root, rbox(0.03, 0.014, 0.05, 0.005, 1), mat('rubber'), [sx * (W / 2 - 0.12), 0.007, sz * (0.12 + Math.tan(0.42) * H / 2)]);
    }
    add(root, cyl(0.008, 0.008, D - 0.08, 10), mat('alu'), [sx * (W / 2 - 0.12), H / 2, 0], [Math.PI / 2, 0, 0]);
  }
  // farol de camping a pilas: luz cálida que hace legible la mesa
  const lantern = new THREE.Group();
  const lbody = mat('plasticDark', { color: 0x2a3a2a });
  add(lantern, cyl(0.045, 0.05, 0.03, 24), lbody, [0, 0.015, 0]);
  const glow = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffc27a, emissiveIntensity: 2.5, roughness: 0.3, transparent: true, opacity: 0.92 });
  add(lantern, cyl(0.035, 0.035, 0.09, 24), glow, [0, 0.075, 0]);
  for (let i = 0; i < 4; i++) add(lantern, rbox(0.006, 0.09, 0.006, 0.002, 1), lbody, [Math.cos(i * Math.PI / 2) * 0.037, 0.075, Math.sin(i * Math.PI / 2) * 0.037]);
  add(lantern, lathe([[0, 0.12], [0.05, 0.12], [0.045, 0.135], [0, 0.145]], 24), lbody);
  add(lantern, new THREE.TorusGeometry(0.03, 0.004, 8, 24, Math.PI), mat('alu'), [0, 0.145, 0]);
  lantern.position.set(W / 2 - 0.1, H + 0.0125, -D / 2 + 0.12);
  lantern.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.add(lantern);
  const lamp = new THREE.PointLight(0xffc98a, 1.6, 5, 2);
  lamp.position.set(W / 2 - 0.1, H + 0.2, -D / 2 + 0.12);
  root.add(lamp);

  // posición: ancla del mundo si existe; si no, delante-izquierda del punto de aparición
  const a = ctx.world?.equipmentAnchor;
  let yaw;
  if (a) {
    root.position.copy(a.pos ?? a.position);
    yaw = a.yaw ?? 0;
  } else {
    const sp = ctx.world?.playerSpawn ?? new THREE.Vector3();
    const y0 = ctx.world?.playerSpawnYaw ?? 0;
    const fwd = new THREE.Vector3(-Math.sin(y0), 0, -Math.cos(y0));
    const right = new THREE.Vector3(Math.cos(y0), 0, -Math.sin(y0));
    root.position.copy(sp).addScaledVector(fwd, 1.5).addScaledVector(right, -1.1);
    yaw = y0 + 0.5;
  }
  root.rotation.y = yaw;
  ctx.scene.add(root);
  root.updateMatrixWorld(true);
  // colisión para el jugador
  const box = new THREE.Box3().setFromObject(top);
  box.min.y = root.position.y; box.expandByScalar(0.02);
  ctx.world?.colliders?.push(box);

  // huecos en la mesa (coordenadas locales)
  const spots = [];
  const cols = 6;
  for (let i = 0; i < items.length; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    spots.push(new THREE.Vector3(-W / 2 + 0.14 + c * ((W - 0.38) / (cols - 1)), H + 0.0125, r === 0 ? 0.13 : -0.12));
  }
  const home = new Map();
  const yq = new THREE.Quaternion();

  function restock(list) {
    list.forEach((it, i) => {
      const local = spots[i % spots.length];
      home.set(it, local);
      const w = root.localToWorld(local.clone());
      placeAt(it, w, true);
      it.root.position.y = w.y + (it.tableY ?? it.restY);
      it.root.quaternion.setFromEuler(it.tableRot ?? it.restRot);
      yq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (it.tableYaw ?? 0));
      it.root.quaternion.premultiply(yq);
      it.onTable?.();
    });
  }
  restock(items);

  return { root, restock, taken() {}, lamp, update() {} };
}

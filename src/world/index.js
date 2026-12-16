import * as THREE from 'three';
// RELLENO PROVISIONAL — el agente MUNDO lo sustituye.
export async function createWorld(ctx) {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x444444 }));
  floor.rotation.x = -Math.PI / 2; root.add(floor);
  const light = new THREE.PointLight(0xffddaa, 5, 10); light.position.set(0, 2.5, 0); root.add(light);
  ctx.scene.add(root, new THREE.AmbientLight(0xffffff, 0.2));
  const box = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
  ctx.world = { root, colliders: [], rooms: [{ id: 'sala', name: 'Salón', box, lights: [light], floorY: 0 }],
    roomAt: (p) => (box.containsPoint(p) ? ctx.world.rooms[0] : null), doors: [], interactables: [],
    playerSpawn: new THREE.Vector3(0, 0, 3), vanPos: new THREE.Vector3(0, 0, 10), exitBox: new THREE.Box3(),
    fuseBox: { on: true, toggle() { this.on = !this.on; } }, update() {} };
  ctx.physics = { props: [], throwNearest: () => false, update() {} };
  return ctx.world;
}

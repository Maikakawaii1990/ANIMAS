// RELLENO TEMPORAL (orquestador) para poder compilar mientras el agente EQUIPO termina.
import * as THREE from 'three';
import { Item } from '../item.js';
export function stub(id, name, icon, color, extra = {}) {
  return class extends Item {
    constructor(ctx) {
      super(ctx, { id, name, icon, ...extra });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.12), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      this.model.add(m);
    }
  };
}

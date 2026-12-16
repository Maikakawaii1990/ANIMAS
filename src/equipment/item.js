import * as THREE from 'three';

// Clase base de cualquier objeto del equipo. El mismo modelo 3D sirve en la mano y en el mundo.
//  root  : Group que se mueve entre la mano (hijo del rig de la cámara) y la escena
//  model : las mallas (se ocultan cuando el objeto está guardado en el inventario)
//  luces : hijas directas de root (nunca se ocultan: así no cambia el número de luces y no se recompilan shaders)
export class Item {
  constructor(ctx, def) {
    this.ctx = ctx;
    this.id = def.id;
    this.name = def.name;
    this.icon = def.icon;
    this.consumable = !!def.consumable;
    this.electric = !!def.electric;
    this.uses = def.uses ?? null;
    this.on = false;
    this.state = 'table';           // table | hand | stored | flying | world
    this.root = new THREE.Group();
    this.root.name = 'equipo:' + this.id;
    this.model = new THREE.Group();
    this.root.add(this.model);
    this.root.userData.equipment = this;
    this.handPos = new THREE.Vector3(...(def.handPos ?? [0.17, -0.17, -0.38]));
    this.handRot = new THREE.Euler(...(def.handRot ?? [0, 0, 0]));
    this.restRot = new THREE.Euler(...(def.restRot ?? [0, 0, 0]));
    this.restY = def.restY ?? 0.02;
    this.faceOnPlace = !!def.faceOnPlace;     // al soltarse, orientarse hacia donde mira el jugador
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.glitch = 0;                          // 0..1 interferencias durante una cacería
    this.flightT = 0;
    this.settle = null;
    this.hitbox = null;
  }
  get type() { return this.id; }
  get pos() { return this.root.position; }
  get object() { return this.root; }
  get placed() { return this.state === 'world'; }
  get held() { return this.state === 'hand'; }

  // Caja invisible para que el rayo de interacción acierte con facilidad
  makeHitbox(w, h, d, offset = [0, 0, 0]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
    m.position.set(...offset);
    m.userData.noCollide = true;
    this.root.add(m);
    this.hitbox = m;
    return m;
  }

  setShadows(cast) {
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = cast && !o.userData.noShadow; o.receiveShadow = !o.userData.noReceive; } });
  }

  label() { return 'Coger ' + this.name.toLowerCase(); }
  worldPos(out) { return this.root.getWorldPosition(out); }
  setOn(v) { this.on = !!v; this.ctx.bus.emit('equipment:changed', {}); }
  toggle() { this.setOn(!this.on); this.ctx.audio?.play('interruptor', { pos: this.worldPos(new THREE.Vector3()), volume: 0.35, rate: 1.6 }); }
  use() { if (this.electric) this.toggle(); }
  secondary() { this.use(); }
  onPlaced() {}
  onPicked() {}
  update() {}
}

import * as THREE from 'three';

// Grafo de navegación muy simple a partir de rooms/doors del mundo:
// nodos = centros de estancia + puertas (+ huecos sin puerta entre estancias contiguas).
// Si el mundo no da puertas ni estancias contiguas, la persecución va en línea recta con colisiones.
const _ray = new THREE.Ray(), _v = new THREE.Vector3(), _box = new THREE.Box3();

export function segmentBlocked(colliders, a, b, extra = null) {
  _v.subVectors(b, a); const len = _v.length(); if (len < 1e-4) return false;
  _ray.origin.copy(a); _ray.direction.copy(_v).divideScalar(len);
  const test = (list) => {
    if (!list) return false;
    for (const box of list) {
      if (box.containsPoint(a)) continue;
      const hit = _ray.intersectBox(box, _v);
      if (hit && hit.distanceTo(a) < len) return true;
    }
    return false;
  };
  return test(colliders) || test(extra);
}

export function buildNav(world) {
  const nodes = []; // { id, pos, roomId, links:Set<idx> }
  const roomNode = new Map();
  const rooms = world?.rooms || [];
  const cols = world?.colliders || [];
  const add = (pos, roomId) => { nodes.push({ pos: pos.clone(), roomId, links: new Set() }); return nodes.length - 1; };
  const link = (a, b) => { if (a === b) return; nodes[a].links.add(b); nodes[b].links.add(a); };
  const tmp = new THREE.Vector3();

  for (const r of rooms) {
    const c = r.box.getCenter(new THREE.Vector3());
    c.y = r.floorY ?? r.box.min.y;
    // si el centro cae dentro de un mueble, busca un punto libre
    if (pointBlocked(cols, c)) {
      for (let i = 0; i < 30; i++) {
        tmp.set(THREE.MathUtils.lerp(r.box.min.x + 0.5, r.box.max.x - 0.5, Math.random()), c.y, THREE.MathUtils.lerp(r.box.min.z + 0.5, r.box.max.z - 0.5, Math.random()));
        if (!pointBlocked(cols, tmp)) { c.copy(tmp); break; }
      }
    }
    roomNode.set(r.id, add(c, r.id));
  }
  const linked = new Set();
  for (const d of world?.doors || []) {
    if (!d.mesh) continue;
    // la hoja gira: el marco es más estable si existe; si no, usamos la bisagra y el ancho
    const p = (d.frame || d.pivot || d.mesh).getWorldPosition(new THREE.Vector3());
    if (d.center) p.copy(d.center);
    const near = rooms.filter((r) => { _box.copy(r.box).expandByScalar(0.9); return _box.containsPoint(tmp.set(p.x, (r.floorY ?? r.box.min.y) + 1, p.z)); });
    if (near.length < 1) continue;
    p.y = near[0].floorY ?? near[0].box.min.y;
    const idx = add(p, null);
    nodes[idx].door = d;
    for (const r of near) { link(idx, roomNode.get(r.id)); }
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) linked.add(near[i].id + '|' + near[j].id).add(near[j].id + '|' + near[i].id);
  }
  // huecos abiertos entre estancias contiguas sin puerta
  const a = new THREE.Box3(), b = new THREE.Box3(), inter = new THREE.Box3();
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const ra = rooms[i], rb = rooms[j];
      if (linked.has(ra.id + '|' + rb.id)) continue;
      a.copy(ra.box).expandByScalar(0.2); b.copy(rb.box).expandByScalar(0.2);
      if (!a.intersectsBox(b)) continue;
      inter.copy(a).intersect(b);
      const sz = inter.getSize(new THREE.Vector3());
      if (Math.max(sz.x, sz.z) < 0.8) continue;
      const fy = Math.max(ra.floorY ?? ra.box.min.y, rb.floorY ?? rb.box.min.y);
      if (Math.abs((ra.floorY ?? 0) - (rb.floorY ?? 0)) > 1.5 && !/escaler/i.test(ra.name + rb.name)) continue;
      // busca a lo largo de la frontera un punto por el que se pueda pasar
      const ca = roomNode.get(ra.id), cb = roomNode.get(rb.id);
      let best = null;
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const m = new THREE.Vector3(
          sz.x > sz.z ? THREE.MathUtils.lerp(inter.min.x + 0.4, inter.max.x - 0.4, t) : (inter.min.x + inter.max.x) / 2, fy,
          sz.x > sz.z ? (inter.min.z + inter.max.z) / 2 : THREE.MathUtils.lerp(inter.min.z + 0.4, inter.max.z - 0.4, t));
        const a1 = nodes[ca].pos.clone().setY(fy + 1), m1 = m.clone().setY(fy + 1), b1 = nodes[cb].pos.clone().setY(fy + 1);
        const nrm = sz.x > sz.z ? new THREE.Vector3(0, 0, 0.7) : new THREE.Vector3(0.7, 0, 0);
        if (!segmentBlocked(cols, m1.clone().sub(nrm), m1.clone().add(nrm))) { best = m; if (!segmentBlocked(cols, a1, m1) && !segmentBlocked(cols, m1, b1)) break; }
      }
      if (!best) continue;
      const idx = add(best, null);
      link(idx, ca); link(idx, cb);
    }
  }

  function nearestNode(pos, roomId) {
    if (roomId != null && roomNode.has(roomId)) return roomNode.get(roomId);
    let bi = -1, bd = Infinity;
    nodes.forEach((n, i) => { const d = n.pos.distanceToSquared(pos); if (d < bd) { bd = d; bi = i; } });
    return bi;
  }

  // A* sobre el grafo; devuelve una lista de puntos (sin incluir el origen)
  function path(from, fromRoom, to, toRoom) {
    if (!nodes.length) return [to.clone()];
    if (fromRoom != null && fromRoom === toRoom) return [to.clone()];
    const s = nearestNode(from, fromRoom), g = nearestNode(to, toRoom);
    if (s < 0 || g < 0) return [to.clone()];
    const open = new Set([s]), came = new Map(), gs = new Map([[s, 0]]), fs = new Map([[s, nodes[s].pos.distanceTo(nodes[g].pos)]]);
    while (open.size) {
      let cur = -1, bf = Infinity;
      for (const o of open) { const f = fs.get(o) ?? Infinity; if (f < bf) { bf = f; cur = o; } }
      if (cur === g) break;
      open.delete(cur);
      for (const nb of nodes[cur].links) {
        const ng = gs.get(cur) + nodes[cur].pos.distanceTo(nodes[nb].pos);
        if (ng < (gs.get(nb) ?? Infinity)) { came.set(nb, cur); gs.set(nb, ng); fs.set(nb, ng + nodes[nb].pos.distanceTo(nodes[g].pos)); open.add(nb); }
      }
    }
    if (!came.has(g) && s !== g) return [to.clone()];
    const out = [to.clone()];
    let c = g;
    while (c !== s && c !== undefined) { if (c !== g || toRoom == null) out.unshift(nodes[c].pos.clone()); c = came.get(c); }
    // descarta el primer nodo si es el centro de nuestra propia estancia (vamos directos a la puerta)
    if (out.length > 1 && nodes[s].roomId === fromRoom) { /* ya excluido: s no se añade */ }
    return out;
  }

  return { nodes, roomNode, path, nearestNode, doors: nodes.filter((n) => n.door) };
}

export function pointBlocked(cols, p, r = 0.25) {
  _box.min.set(p.x - r, p.y + 0.3, p.z - r);
  _box.max.set(p.x + r, p.y + 1.6, p.z + r);
  for (const b of cols || []) if (b.intersectsBox(_box)) return true;
  return false;
}

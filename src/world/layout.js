// Planta del Pazo de Valdeorras (planta baja + bodega semisótano).
// Fachada principal en z = 0 mirando a +z (hacia la furgoneta). Todo en metros.

export const FLOOR = 0.45;            // nivel del suelo interior (zócalo de granito)
export const CEIL_H = 3.3;
export const CEIL = FLOOR + CEIL_H;   // 3.75
export const EAVE = 7.65;             // alero
export const BODEGA_FLOOR = -1.0;
export const BODEGA_CEIL = 2.7;
export const TI = 0.16, TE = 0.6;     // grosor muros interiores / exteriores

// Rectángulos interiores (caras de muro) de cada estancia
export const ROOMS = [
  { id: 'recibidor', name: 'Recibidor', x0: -2.42, x1: 2.42, z0: -6.52, z1: -0.6, floor: 'stoneFloor', wall: 'plaster', ceil: 'ceiling', beams: 'x', base: 'stone' },
  { id: 'salon', name: 'Salón', x0: 2.58, x1: 11.4, z0: -6.52, z1: -0.6, floor: 'planks', wall: 'wpGreen', ceil: 'ceiling', beams: 'z', base: 'wood', cornice: true, wainscot: false },
  { id: 'biblioteca', name: 'Biblioteca', x0: -6.42, x1: -2.58, z0: -6.52, z1: -0.6, floor: 'planksDark', wall: 'plaster', ceil: 'ceiling', beams: 'x', base: 'wood', wainscot: true },
  { id: 'capilla', name: 'Capilla', x0: -11.4, x1: -6.58, z0: -6.52, z1: -0.6, floor: 'stoneFloor', wall: 'plasterChapel', ceil: 'ceiling', beams: 'x', base: 'stone' },
  { id: 'pasillo', name: 'Pasillo', x0: -11.4, x1: 11.4, z0: -8.52, z1: -6.68, floor: 'planks', wall: 'plasterB', ceil: 'ceiling', beams: 'x', base: 'wood', beamStep: 1.1 },
  { id: 'nina', name: 'Habitación de la niña', x0: -11.4, x1: -7.58, z0: -15.4, z1: -8.68, floor: 'planks', wall: 'wpRose', ceil: 'ceiling', beams: 'x', base: 'wood' },
  { id: 'dormitorio', name: 'Dormitorio principal', x0: -7.42, x1: -2.08, z0: -15.4, z1: -8.68, floor: 'planks', wall: 'wpRed', ceil: 'ceiling', beams: 'x', base: 'wood', cornice: true },
  { id: 'bano', name: 'Baño', x0: -1.92, x1: 1.42, z0: -15.4, z1: -8.68, floor: 'hydro', wall: 'plaster', ceil: 'ceiling', beams: null, base: 'tile' },
  { id: 'comedor', name: 'Comedor', x0: 1.58, x1: 6.42, z0: -15.4, z1: -8.68, floor: 'planksDark', wall: 'plaster', ceil: 'ceiling', beams: 'x', base: 'wood', wainscot: true, cornice: true },
  { id: 'cocina', name: 'Cocina', x0: 6.58, x1: 11.4, z0: -15.4, z1: -8.68, floor: 'stoneFloorDark', wall: 'plasterKitchen', ceil: 'ceiling', beams: 'x', base: 'stone' },
  { id: 'bodega', name: 'Bodega', x0: 6.0, x1: 11.4, z0: -22.4, z1: -16.0, floor: 'stoneFloorDark', wall: 'graniteInt', ceil: 'ceiling', beams: 'x', base: null, floorY: BODEGA_FLOOR, ceilY: BODEGA_CEIL },
];
for (const r of ROOMS) { r.floorY ??= FLOOR; r.ceilY ??= CEIL; }

// Muros (línea central). axis 'x' = el muro corre a lo largo de X en z=c; 'z' = corre a lo largo de Z en x=c.
export const WALLS = [
  // exteriores del pazo (hasta el alero)
  { axis: 'x', c: -0.3, a0: -12, a1: 12, t: TE, y0: 0, y1: EAVE, ext: true, face: +1 },
  { axis: 'x', c: -15.7, a0: -12, a1: 12, t: TE, y0: 0, y1: EAVE, ext: true, face: -1 },
  { axis: 'z', c: -11.7, a0: -16, a1: 0, t: TE, y0: 0, y1: EAVE, ext: true, face: -1 },
  { axis: 'z', c: 11.7, a0: -16, a1: 0, t: TE, y0: 0, y1: EAVE, ext: true, face: +1 },
  // anexo de la bodega
  { axis: 'x', c: -22.7, a0: 5.4, a1: 12, t: TE, y0: BODEGA_FLOOR, y1: 3.1, ext: true, face: -1 },
  { axis: 'z', c: 5.7, a0: -23, a1: -16, t: TE, y0: BODEGA_FLOOR, y1: 3.1, ext: true, face: -1 },
  { axis: 'z', c: 11.7, a0: -23, a1: -16, t: TE, y0: BODEGA_FLOOR, y1: 3.1, ext: true, face: +1 },
  { axis: 'x', c: -15.7, a0: 5.4, a1: 12, t: TE, y0: BODEGA_FLOOR, y1: 0, ext: false },
  // interiores
  { axis: 'x', c: -6.6, a0: -11.4, a1: 11.4, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'x', c: -8.6, a0: -11.4, a1: 11.4, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: -6.5, a0: -6.6, a1: -0.6, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: -2.5, a0: -6.6, a1: -0.6, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: 2.5, a0: -6.6, a1: -0.6, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: -7.5, a0: -15.4, a1: -8.6, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: -2.0, a0: -15.4, a1: -8.6, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: 1.5, a0: -15.4, a1: -8.6, t: TI, y0: FLOOR, y1: CEIL },
  { axis: 'z', c: 6.5, a0: -15.4, a1: -8.6, t: TI, y0: FLOOR, y1: CEIL },
  // muro lateral de la escalera de la bodega
  { axis: 'z', c: 9.82, a0: -18.24, a1: -16, t: TI, y0: BODEGA_FLOOR, y1: BODEGA_CEIL },
];

const D = (axis, c, a, extra = {}) => ({ axis, c, a, w: 0.9, y0: FLOOR, y1: FLOOR + 2.15, kind: 'door', ...extra });
const WIN = (axis, c, a, extra = {}) => ({ axis, c, a, w: 1.1, y0: FLOOR + 0.85, y1: FLOOR + 2.6, kind: 'window', ...extra });
const UP = (axis, c, a, extra = {}) => ({ axis, c, a, w: 1.0, y0: 4.75, y1: 6.55, kind: 'window', upper: true, ...extra });

// hinge: extremo de la bisagra (-1 = lado de menor coordenada a, +1 = mayor); swing: hacia qué lado abre (+1/-1 en el eje normal)
export const OPENINGS = [
  // fachada principal
  D('x', -0.3, 0, { w: 1.3, y1: FLOOR + 2.7, id: 'principal', main: true, hinge: -1, swing: -1 }),
  WIN('x', -0.3, -9), WIN('x', -0.3, -4.5), WIN('x', -0.3, 5), WIN('x', -0.3, 9),
  UP('x', -0.3, -9), UP('x', -0.3, -4.5), UP('x', -0.3, 5, { galeria: true }), UP('x', -0.3, 9, { galeria: true }),
  // fachada trasera
  WIN('x', -15.7, -9.5), WIN('x', -15.7, -4.7), WIN('x', -15.7, -0.25, { w: 0.7, y0: FLOOR + 1.5, y1: FLOOR + 2.55 }),
  WIN('x', -15.7, 4), WIN('x', -15.7, 8.0),
  D('x', -15.7, 10.6, { id: 'bodega', hinge: 1, swing: 1 }),
  UP('x', -15.7, -9.5), UP('x', -15.7, -4.7), UP('x', -15.7, 4), UP('x', -15.7, 8.0),
  // laterales
  WIN('z', -11.7, -3.5, { w: 0.9, y0: FLOOR + 0.9, y1: FLOOR + 2.8, arch: true }), WIN('z', -11.7, -7.6, { w: 0.9 }), WIN('z', -11.7, -12),
  WIN('z', 11.7, -3.5), WIN('z', 11.7, -7.6, { w: 0.9 }), WIN('z', 11.7, -12),
  UP('z', -11.7, -3.5), UP('z', -11.7, -12), UP('z', 11.7, -3.5), UP('z', 11.7, -12),
  // bodega: respiradero alto
  WIN('x', -22.7, 8.6, { w: 0.6, y0: 1.6, y1: 2.3, bars: true }),
  WIN('z', 5.7, -19.5, { w: 0.6, y0: 1.6, y1: 2.3, bars: true }),
  // puertas interiores — muro z=-6.6 (delante: +z, pasillo: -z)
  D('x', -6.6, -9, { id: 'capilla', hinge: -1, swing: 1 }),
  D('x', -6.6, -4.5, { id: 'biblioteca', hinge: 1, swing: 1 }),
  { axis: 'x', c: -6.6, a: 0, w: 2.2, y0: FLOOR, y1: FLOOR + 2.65, kind: 'arch' },
  D('x', -6.6, 4, { id: 'salon', hinge: -1, swing: 1 }),
  // muro z=-8.6 (pasillo: +z, fondo: -z)
  D('x', -8.6, -9.5, { id: 'nina', hinge: 1, swing: -1 }),
  D('x', -8.6, -4, { id: 'dormitorio', hinge: -1, swing: -1 }),
  D('x', -8.6, -0.25, { id: 'bano', w: 0.8, hinge: 1, swing: -1 }),
  D('x', -8.6, 3, { id: 'comedor', w: 1.0, hinge: -1, swing: -1 }),
  D('x', -8.6, 8.5, { id: 'cocina', hinge: 1, swing: -1 }),
  // laterales interiores
  D('z', -2.5, -3.5, { id: 'bib_rec', hinge: 1, swing: 1 }),
  D('z', 2.5, -3.5, { id: 'rec_salon', w: 1.1, hinge: -1, swing: 1 }),
  D('z', 6.5, -12, { id: 'com_coc', hinge: 1, swing: -1 }),
];

// Rampa de la escalera de la bodega
export const STAIRS = { x0: 9.9, x1: 11.4, zTop: -16.0, zBot: -18.24, yTop: FLOOR, yBot: BODEGA_FLOOR, steps: 8 };
// Escalinata de la entrada
export const PORCH = { x0: -1.9, x1: 1.9, steps: [[0.0, 0.42, FLOOR], [0.42, 0.84, 0.30], [0.84, 1.26, 0.15]] };

export const FOOTPRINT = { x0: -12, x1: 12, z0: -16, z1: 0 };
export const ANNEX = { x0: 5.4, x1: 12, z0: -23, z1: -16 };

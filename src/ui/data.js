// Datos de la interfaz: pruebas y entidades (con respaldo local si FANTASMA aún no los publica),
// consejos de carga, el encargo y las dificultades.
const typesMod = import.meta.glob('../ghost/types.js', { eager: true });
const evMod = import.meta.glob('../ghost/evidence.js', { eager: true });

const FALLBACK_EVIDENCE = [
  { id: 'cem5', name: 'CEM nivel 5', tool: 'Detector CEM' },
  { id: 'psicofonia', name: 'Psicofonía', tool: 'Radio de onda corta' },
  { id: 'huellas', name: 'Huellas', tool: 'Linterna UV' },
  { id: 'bajo_cero', name: 'Temperaturas bajo cero', tool: 'Termómetro' },
  { id: 'escritura', name: 'Escritura en la libreta', tool: 'Libreta de ánimas' },
  { id: 'orbes', name: 'Fuegos fatuos (orbes)', tool: 'Cámara de vídeo' },
  { id: 'sombra', name: 'Silueta en el proyector', tool: 'Proyector láser' },
];
const FALLBACK_TYPES = [
  { id: 'anima', name: 'Ánima en pena', evidence: ['cem5', 'escritura', 'bajo_cero'], description: 'Alma que no encontró descanso y vaga por el lugar donde murió.', strengths: 'Paciente.', weaknesses: 'El cirio la calma.' },
  { id: 'trasno', name: 'Trasno', evidence: ['cem5', 'huellas', 'orbes'], description: 'Duende travieso gallego que desordena la casa.', strengths: 'Mueve objetos sin cesar.', weaknesses: 'Se cansa pronto.' },
  { id: 'meiga', name: 'Meiga', evidence: ['psicofonia', 'escritura', 'sombra'], description: 'Bruja que sigue atada al pazo.', strengths: 'Ataca con cordura alta.', weaknesses: 'El romero la ahuyenta.' },
  { id: 'urco', name: 'Urco', evidence: ['bajo_cero', 'huellas', 'sombra'], description: 'Perro negro de ojos encendidos.', strengths: 'Rápido.', weaknesses: 'Teme la sal.' },
  { id: 'estadea', name: 'Estadea', evidence: ['psicofonia', 'orbes', 'bajo_cero'], description: 'Procesión de difuntos con velas.', strengths: 'Apaga luces.', weaknesses: 'Lenta.' },
  { id: 'lavandeira', name: 'Lavandeira', evidence: ['cem5', 'psicofonia', 'huellas'], description: 'Espíritu que lava sudarios en el río.', strengths: 'Rara vez se deja ver.', weaknesses: 'Odia el agua bendita.' },
];

export const EVIDENCE = evMod['../ghost/evidence.js']?.EVIDENCE ?? FALLBACK_EVIDENCE;
export const GHOST_TYPES = typesMod['../ghost/types.js']?.GHOST_TYPES ?? FALLBACK_TYPES;
export const USING_FALLBACK = !typesMod['../ghost/types.js'] || !evMod['../ghost/evidence.js'];

export const TIPS = [
  'Las ánimas no soportan la luz del cirio. Una vela encendida en la mano retrasa su paciencia.',
  'Si la radio crepita y nadie contesta, prueba a apagar las luces. A los muertos no les gusta hablar con público.',
  'La cordura no se ve en el reloj: se mira en el monitor de la furgoneta. Para algo la pagamos.',
  'Durante una cacería, los aparatos eléctricos parpadean. Si tu linterna titubea, corre. O reza. Mejor corre.',
  'El termómetro no miente: por debajo de cero grados, algo te está respirando en la nuca.',
  'Marca en el diario las pruebas que encuentres y tacha las que descartes. Tres pruebas bastan para dar nombre al difunto.',
  'La sal en el umbral delata pasos que ningún vivo daría.',
  'Un termo de caldo caliente devuelve algo de cordura. La receta es de la abuela de Xurxo y no se discute.',
  'Las meigas, haberlas, haylas. Las facturas de la asociación, también.',
  'Agáchate con C para hacer menos ruido. Correr (Mayús) cansa y se oye en toda la casa.',
  'La cámara de vídeo ve lo que tus ojos no: fuegos fatuos flotando en la oscuridad.',
  'Deja la libreta de ánimas en la estancia del espíritu. Algunos tienen mucho que contar.',
  'Si la puerta se cierra sola, no es la corriente. En los pazos nunca es la corriente.',
  'Pulsa V con la radio para formular preguntas. Habla con educación: son de otra época.',
];

export const DIFFICULTIES = [
  { id: 'aficionado', name: 'Aficionado', mult: 1, setup: '5 min de preparación', sanity: 'La cordura cae despacio', hunts: 'Cacerías breves y escasas', note: 'Para quien todavía duerme con la luz encendida.' },
  { id: 'intermedio', name: 'Intermedio', mult: 2, setup: '2 min de preparación', sanity: 'La cordura cae con normalidad', hunts: 'Cacerías frecuentes', note: 'El encargo habitual de la asociación.' },
  { id: 'profesional', name: 'Profesional', mult: 3, setup: 'Sin preparación', sanity: 'La cordura se desploma', hunts: 'Cacerías largas, sin aviso', note: 'Sólo para socios con el seguro al día.' },
];

export const CASE = {
  expediente: 'AGIP-1987/OU-114',
  lugar: 'Pazo de Valdeorras',
  direccion: 'Lugar da Ermida, 3 · 32348 Vilardesilva (Ourense)',
  cliente: 'D.ª Remedios Feixó Sanmartín, sobrina y heredera',
  fecha: 'Noche del 1 al 2 de noviembre',
  hora: '23:47',
  descripcion: [
    'Desde el entierro de su tía, la heredera denuncia golpes en la capilla del pazo, un olor persistente a cera quemada y una mecedora que «se balancea cuando le da la gana».',
    'El cura de la parroquia se niega a subir. El notario, tampoco. Los vecinos hablan de la Santa Compaña y cierran las contraventanas al anochecer.',
    'Se solicita a la Asociación que identifique a la entidad presente en la casa antes de la venta del inmueble. Se ruega no romper la vajilla de Sargadelos.',
  ],
  honorarios: 180,
};

export const RADIO_QUESTIONS = [
  '¿Hay alguien aquí?',
  '¿Dónde estás?',
  '¿Qué edad tienes?',
  '¿Quieres que me vaya?',
  '¿Estás muerto?',
  'Danos una señal',
];

export const DEFAULT_OBJECTIVES = [
  'Identificar el tipo de entidad',
  'Reunir tres pruebas',
  'Presenciar un suceso paranormal',
  'Salir con vida del pazo',
];

export function typeById(id) { return GHOST_TYPES.find((t) => t.id === id) || null; }
export function evidenceName(id) { return EVIDENCE.find((e) => e.id === id)?.name ?? id; }
export function euros(n) { return `${Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' })} €`; }
